import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

import { createClient, type Config } from '@libsql/client'
import { sql } from '@payloadcms/db-sqlite'
import { APIError, createLocalReq, type PayloadRequest } from 'payload'

import { getBlogPlan, snapshotBlogVersion } from '@/lib/blogEditorial'
import { withBlogPublication } from './blogAccess'
import { checkBlogAuthority, checkBlogReleasePrerequisites, type BlogAction } from './blogReviewPolicy'

export type EditorialCommand = {
  action: BlogAction
  postId: number
  versionId: number
  key: string
  comments?: string
  topicConfirmed?: boolean
}

export async function runEditorialCommand(source: PayloadRequest, command: EditorialCommand) {
  for (const backoff of [25, 75, 150]) {
    try {
      return await applyEditorialCommand(source, command)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'SQLITE_BUSY')) throw error
      await delay(backoff)
    }
  }
  return applyEditorialCommand(source, command)
}

async function applyEditorialCommand(source: PayloadRequest, command: EditorialCommand) {
  const payload = source.payload
  const transactionID = randomUUID()
  const req = await createLocalReq({ req: { transactionID, headers: source.headers }, user: source.user ?? undefined }, payload)
  const { action, postId, versionId, key } = command
  const fingerprint = JSON.stringify([postId, versionId, command.comments ?? '', command.topicConfirmed === true])
  const sessions = payload.db.sessions as Record<string, { db: unknown }> | undefined
  if (!sessions) throw new Error("Payload SQLite transaction sessions are not initialized")
  let writeCompleted = false
  let actorId: number | undefined
  try {
    return await payload.db.drizzle.transaction(async (db) => {
      sessions[transactionID] = { db }
      try {
        const actor = await checkBlogAuthority(req, action)
        actorId = actor.id
        const [previous] = await db.all<{ fingerprint: string; result: string }>(sql`
          SELECT fingerprint, result FROM blog_editorial_receipts WHERE actor_id = ${actor.id}
            AND action = ${action} AND request_key = ${key}`)
        if (previous) {
          if (previous.fingerprint !== fingerprint) throw new APIError('REQUEST_KEY_CONFLICT', 409)
          return JSON.parse(previous.result) as EditorialResult
        }

        const { docs: [latest] } = await payload.findVersions({
          collection: 'blog-posts', where: { parent: { equals: postId } }, depth: 0, limit: 1, sort: '-id', req,
        })
        if (!latest || Number(latest.id) !== versionId || (action !== 'withdraw' && latest.version._status !== 'draft')) {
          throw new APIError('VERSION_CONFLICT', 409)
        }
        const candidate = latest.version
        let { contentHash, snapshot } = snapshotBlogVersion(candidate)
        const { docs: [event] } = await payload.find({
          collection: 'blog-version-events', where: { article: { equals: postId }, versionId: { equals: versionId } },
          depth: 0, limit: 1, sort: '-id', req,
        })

        let result: EditorialResult
        if (action === 'withdraw') {
          if (!command.comments?.trim()) throw new APIError('WITHDRAWAL_REASON_REQUIRED', 400)
          const current = await payload.findByID({ collection: 'blog-posts', id: postId, draft: false, depth: 0, req })
          if (current._status !== 'published') throw new APIError('ARTICLE_NOT_PUBLIC', 409)
          const { docs: [release] } = await payload.find({
            collection: 'blog-version-events', req, depth: 0, limit: 1, sort: '-id',
            where: { article: { equals: postId }, reviewStatus: { equals: 'published' } },
          })
          if (!release?.publishedVersionId) throw new APIError('PUBLISHED_SNAPSHOT_REQUIRED', 409)
          const publicSnapshot = snapshotBlogVersion(current)
          contentHash = publicSnapshot.contentHash
          snapshot = publicSnapshot.snapshot
          const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = candidate
          const withdrawn = await withBlogPublication(req, () => payload.update({
            collection: 'blog-posts', id: postId, req, draft: false, publishAllLocales: false, depth: 0,
            data: { ...data, _status: 'draft' },
          }))
          if (withdrawn._status !== 'draft') throw new APIError('WITHDRAWAL_FAILED', 500)
          result = { postId, versionId, status: 'withdrawn', publishedVersionId: release.publishedVersionId, publicUrl: '/blog/' + current.slug + '/' }
        } else if (action !== 'publish') {
          if (action === 'submit' ? Boolean(event) : event?.reviewStatus !== 'pending-review') {
            throw new APIError('INVALID_REVIEW_TRANSITION', 409)
          }
          if (action === 'reject' && !command.comments?.trim()) throw new APIError('REJECTION_REASON_REQUIRED', 400)
          if (action === 'approve' && getBlogPlan(candidate.articleId)?.pendingTopicReview && !command.topicConfirmed) {
            throw new APIError('TOPIC_REVIEW_REQUIRED', 409)
          }
          if (action === 'approve') await checkBlogReleasePrerequisites(req, candidate)
          result = { postId, versionId, status: action === 'submit' ? 'pending-review' : action === 'approve' ? 'approved' : 'rejected' }
        } else {
          if (event?.reviewStatus !== 'approved' || event.contentHash !== contentHash ||
              (getBlogPlan(candidate.articleId)?.pendingTopicReview && !event.topicConfirmed)) {
            throw new APIError('APPROVED_SNAPSHOT_REQUIRED', 409)
          }
          await checkBlogReleasePrerequisites(req, candidate)
          const [claim] = await db.all<{ article_id: string }>(sql`SELECT article_id FROM blog_slug_claims WHERE slug = ${candidate.slug}`)
          if (claim && claim.article_id !== candidate.articleId) throw new APIError('SLUG_CONFLICT', 409)
          await db.run(sql`UPDATE blog_slug_claims SET status = 'historical' WHERE article_id = ${candidate.articleId} AND status = 'current'`)
          await db.run(sql`INSERT INTO blog_slug_claims(slug, article_id, status) VALUES(${candidate.slug}, ${candidate.articleId}, 'current')
            ON CONFLICT(slug) DO UPDATE SET status = 'current'`)
          const publishedAt = (await payload.findByID({
            collection: 'blog-posts', id: postId, draft: false, depth: 0, req,
          })).publishedAt ?? new Date().toISOString()
          const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, ...data } = candidate
          await withBlogPublication(req, () => payload.update({
            collection: 'blog-posts', id: postId, req, draft: false, depth: 0,
            data: { ...data, publishedAt, _status: 'published' },
          }))
          const { docs: [published] } = await payload.findVersions({
            collection: 'blog-posts', where: { parent: { equals: postId } }, depth: 0, limit: 1, sort: '-id', req,
          })
          if (!published || published.version._status !== 'published' || snapshotBlogVersion(published.version).contentHash !== contentHash) {
            throw new APIError('PUBLISHED_SNAPSHOT_MISMATCH', 500)
          }
          result = { postId, versionId, status: 'published', publishedVersionId: Number(published.id), publicUrl: '/blog/' + candidate.slug + '/' }
        }

        await payload.create({
          collection: 'blog-version-events', req, depth: 0,
          data: {
            articleCode: candidate.articleId, article: postId, versionId, actor: actor.id,
            reviewStatus: result.status, contentHash, snapshot, comments: command.comments,
            topicConfirmed: command.topicConfirmed, publicUrl: result.publicUrl, publishedVersionId: result.publishedVersionId,
          },
        })
        await db.run(sql`INSERT INTO blog_editorial_receipts(actor_id, action, request_key, fingerprint, result)
          VALUES (${actor.id}, ${action}, ${key}, ${fingerprint}, ${JSON.stringify(result)})`)
        writeCompleted = true
        return result
      } finally {
        delete sessions[transactionID]
      }
    })
  } catch (error) {
    if (!writeCompleted || actorId === undefined) throw error
    // Use a fresh primary connection after the writer has exited its transaction.
    let observer: ReturnType<typeof createClient> | undefined
    try {
      const clientConfig = 'clientConfig' in payload.db ? payload.db.clientConfig : null
      if (!clientConfig || typeof clientConfig !== 'object' || !('url' in clientConfig) || typeof clientConfig.url !== 'string') {
        throw new Error('The Payload SQLite adapter does not expose its client configuration')
      }
      observer = createClient(clientConfig as Config)
      const { rows: [previous] } = await observer.execute({
        sql: 'SELECT fingerprint, result FROM blog_editorial_receipts WHERE actor_id = ? AND action = ? AND request_key = ?',
        args: [actorId, action, key],
      })
      if (previous?.fingerprint === fingerprint && typeof previous.result === 'string') {
        return JSON.parse(previous.result) as EditorialResult
      }
      if (previous) throw new APIError('REQUEST_KEY_CONFLICT', 409)
    } catch (verificationError) {
      if (verificationError instanceof APIError) throw verificationError
      payload.logger.warn({ msg: 'Unable to verify article transaction receipt' })
    } finally {
      observer?.close()
    }
    for (let cause: unknown = error; cause instanceof Error; cause = cause.cause) {
      if ('code' in cause && String(cause.code).startsWith('SQLITE_CONSTRAINT')) throw error
    }
    throw new APIError('COMMIT_OUTCOME_UNKNOWN', 503)
  }
}

type EditorialResult = {
  postId: number
  versionId: number
  status: 'pending-review' | 'approved' | 'rejected' | 'published' | 'withdrawn'
  publishedVersionId?: number
  publicUrl?: string
}
