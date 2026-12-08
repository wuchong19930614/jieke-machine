import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PassThrough, Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGzip } from 'node:zlib'
import { dumpDatabase } from '../src/lib/server/backup/dump'
import { decryptBackup, encryptStream } from '../src/lib/server/backup/crypto'
import sharp from 'sharp'
import plannedArticles from './jieke-blog-article-plan-v1.0.2.json'
import { fileURLToPath } from 'node:url'
import { sql } from '@payloadcms/db-sqlite'
import { createClient } from '@libsql/client'
import { createLocalReq } from 'payload'

const database = process.env.DATABASE_URI
assert(database && database.startsWith('file:'), 'An isolated file database is required')
assert(/[/\\]jieke-blog-[a-f0-9]+[/\\]acceptance\.sqlite$/i.test(fileURLToPath(database)), 'Use a dedicated acceptance copy')
assert(!process.env.DATABASE_AUTH_TOKEN)
process.chdir(dirname(fileURLToPath(database)))
const { getPayloadClient } = await import('../src/lib/payload')
const { runEditorialCommand } = await import('../src/lib/server/blogWorkflow')
const { initializeBlogMappings } = await import('../src/lib/server/blogMapping')
const { importBlogDrafts } = await import('../src/lib/server/blogImport')
const { getPublicBlogPost, getBlogRedirect } = await import('../src/lib/server/blogPublic')

const observer = createClient({ url: database })
await observer.execute('PRAGMA journal_mode=WAL')
const payload = await getPayloadClient()
const runID = randomUUID().slice(0, 8)
const postSlug = 'acceptance-' + runID

try {
  const form = { email: runID + '@example.test', password: randomUUID(), role: 'admin' as const }
  const author = await payload.create({ collection: 'users', data: form })
  const reviewer = await payload.create({ collection: 'users', data: { ...form, email: 'review-' + form.email, blogPermissions: ['review'] } })
  const publisher = await payload.create({ collection: 'users', data: { ...form, email: 'publish-' + form.email, blogPermissions: ['publish'] } })
  const initialReq = await createLocalReq({ user: author }, payload)
  const reviewReq = await createLocalReq({ user: reviewer }, payload)
  const publishReq = await createLocalReq({ user: publisher }, payload)
  const product = await payload.create({ collection: 'products', data: { name: 'Isolated acceptance product ' + runID, slug: 'acceptance-' + runID, _status: 'published' } })
  await payload.create({
    collection: 'product-page-cms-mapping', req: initialReq,
    data: { planningProduct: 'P001', product: product.id,
      pageId: 'PROD001', productName: 'Fixture', status: 'verified' },
  })
  const category = await payload.create({
    collection: 'blog-categories', data: { name: 'Acceptance', slug: 'acceptance', description: 'Fixture category', enabled: true, allowIndexing: true },
  })
  const imageData = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#ccc' } }).png().toBuffer()
  const media = await payload.create({
    collection: 'media', data: { alt: 'Isolated fixture' },
    file: { name: runID + '.png', mimetype: 'image/png', size: imageData.length, data: imageData },
  })
  const post = await payload.create({
    collection: 'blog-posts', req: initialReq, draft: false,
    data: {
      articleId: 'ART001', productId: 'P001', targetPageId: 'CAT001', title: 'Acceptance article', slug: postSlug,
      primaryProduct: product.id, category: category.id, coverImage: media.id, coverAlt: 'Test cover', author: 'Acceptance writer',
      excerpt: 'An isolated article.', seoTitle: 'Acceptance article', seoDescription: 'An isolated article.',
      content: { root: { type: 'root', version: 1, direction: null, format: '', indent: 0, children: [
        { type: 'paragraph', version: 1, children: [{ type: 'text', version: 1, text: 'Acceptance body', format: 0, style: '' }] },
      ] } },
      _status: 'published',
    },
  })
  assert.equal(post._status, 'draft')
  assert.equal(await getPublicBlogPost(payload, postSlug), null)
  const latest = async () => Number((await payload.findVersions({
    collection: 'blog-posts', limit: 1, depth: 0, sort: '-id', where: { parent: { equals: post.id } },
  })).docs[0].id)
  const common = { postId: post.id, versionId: await latest() }
  const command = { ...common, action: 'publish' as const, key: 'publish-' + runID }
  await assert.rejects(runEditorialCommand(initialReq, command), /not authorized/)
  await assert.rejects(runEditorialCommand(publishReq, command), /APPROVED_SNAPSHOT_REQUIRED/)
  await runEditorialCommand(initialReq, { ...common, action: 'submit', key: 'submit-' + runID })
  await runEditorialCommand(reviewReq, { ...common, action: 'approve', key: 'approve-' + runID })
  const result = await runEditorialCommand(publishReq, command)
  assert.equal(result.status, 'published')
  assert.deepEqual(await runEditorialCommand(publishReq, command), result)
  await assert.rejects(runEditorialCommand(publishReq, { ...command, versionId: common.versionId + 1 }), /REQUEST_KEY_CONFLICT/)
  await assert.rejects(runEditorialCommand(publishReq, { ...command, key: 'stale-' + runID }), /VERSION_CONFLICT/)
  await payload.update({ collection: 'blog-posts', id: post.id, req: initialReq, draft: true, data: { title: 'Private edit', slug: postSlug + '-next' } })
  assert.equal((await getPublicBlogPost(payload, postSlug))?.title, 'Acceptance article')
  const rows = await observer.execute({
    sql: "SELECT COUNT(*) AS total FROM blog_version_events WHERE article_id = ? AND review_status = 'published'", args: [post.id],
  })
  assert.equal(Number(rows.rows[0].total), 1)
  const second = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...second, action: 'submit', key: 'submit-second-' + runID })
  await runEditorialCommand(reviewReq, { ...second, action: 'approve', key: 'approve-second-' + runID })
  const next = { ...second, action: 'publish' as const, key: 'publish-second-' + runID }
  const drizzle = payload.db.drizzle
  const transaction = drizzle.transaction.bind(drizzle)
  await observer.execute('CREATE TABLE acceptance_deferred (post_id INTEGER REFERENCES blog_posts(id) DEFERRABLE INITIALLY DEFERRED)')
  drizzle.transaction = (async (callback: Parameters<typeof transaction>[0]) => transaction(async (tx) => {
    const result = await callback(tx)
    await tx.run(sql`INSERT INTO acceptance_deferred(post_id) VALUES (-1)`)
    return result
  })) as typeof transaction
  try {
    await assert.rejects(runEditorialCommand(publishReq, next))
  } finally {
    drizzle.transaction = transaction
  }
  assert.equal((await getPublicBlogPost(payload, postSlug))?.title, 'Acceptance article')
  assert.equal(Number((await observer.execute('SELECT COUNT(*) FROM acceptance_deferred')).rows[0][0]), 0)
  const publishCount = async () => Number((await observer.execute({
    sql: "SELECT COUNT(*) FROM blog_version_events WHERE article_id = ? AND review_status = 'published'", args: [post.id],
  })).rows[0][0])
  assert.equal(await publishCount(), 1)

  drizzle.transaction = (async (callback: Parameters<typeof transaction>[0]) => {
    await transaction(callback)
    throw new Error('Fixture discarded the COMMIT response')
  }) as typeof transaction
  try {
    assert.equal((await runEditorialCommand(publishReq, next)).status, 'published')
  } finally {
    drizzle.transaction = transaction
  }
  assert.equal((await getPublicBlogPost(payload, postSlug + '-next'))?.title, 'Private edit')
  assert.equal(await getPublicBlogPost(payload, postSlug), null)
  assert.equal(await getBlogRedirect(payload, postSlug), '/blog/' + postSlug + '-next/')
  const recovered = await runEditorialCommand(publishReq, next)
  assert.equal(await publishCount(), 2)
  for (const replay of await Promise.all([runEditorialCommand(publishReq, next), runEditorialCommand(publishReq, next)])) {
    assert.deepEqual(replay, recovered)
  }
  assert.equal(await publishCount(), 2)
  await payload.update({ collection: 'blog-posts', id: post.id, req: initialReq, draft: true, data: { title: 'Rejected edit' } })
  const rejected = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...rejected, action: 'submit', key: 'submit-reject-' + runID })
  await assert.rejects(runEditorialCommand(reviewReq, { ...rejected, action: 'reject', key: 'reject-no-reason-' + runID }), /REJECTION_REASON_REQUIRED/)
  await runEditorialCommand(reviewReq, { ...rejected, action: 'reject', key: 'reject-' + runID, comments: 'Fixture rejection' })
  await assert.rejects(runEditorialCommand(publishReq, { ...rejected, action: 'publish', key: 'publish-rejected-' + runID }), /APPROVED_SNAPSHOT_REQUIRED/)
  assert.equal((await getPublicBlogPost(payload, postSlug + '-next'))?.title, 'Private edit')

  await payload.update({ collection: 'blog-posts', id: post.id, req: initialReq, draft: true, data: { title: 'Reviewed retry' } })
  const third = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...third, action: 'submit', key: 'submit-third-' + runID })
  await runEditorialCommand(reviewReq, { ...third, action: 'approve', key: 'approve-third-' + runID })
  const firstPublish = { ...third, action: 'publish' as const, key: 'publish-concurrent-' + runID }
  const [winner, follower] = await Promise.all([
    runEditorialCommand(publishReq, firstPublish), runEditorialCommand(publishReq, firstPublish),
  ])
  assert.deepEqual(follower, winner)
  assert.equal(await publishCount(), 3)
  assert.equal((await getPublicBlogPost(payload, postSlug + '-next'))?.title, 'Reviewed retry')

  const mapping = await initializeBlogMappings(payload, author.id)
  assert(mapping.pending.includes('P006') && mapping.pending.includes('P007'))
  assert.equal((await initializeBlogMappings(payload, author.id)).skipped.length, 7)

  const imported = await importBlogDrafts(payload, plannedArticles)
  assert.deepEqual(imported.skipped, ['ART001'])
  assert.equal(imported.created.length, 44)
  assert.deepEqual(imported.failed, [])
  assert.deepEqual(imported.conflicts, [])
  const repeated = await importBlogDrafts(payload, plannedArticles)
  assert.equal(repeated.skipped.length, 45)
  assert.equal(repeated.created.length, 0)
  assert.equal((await getPublicBlogPost(payload, postSlug + '-next'))?.title, 'Reviewed retry')
  await assert.rejects(observer.execute("UPDATE blog_posts SET slug = '' WHERE _status = 'published'"), /Invalid normalized blog slug/)

  const inlineUpload = { type: 'upload', version: 3, relationTo: 'media', value: media.id }
  await observer.execute({ sql: "UPDATE media SET alt = '' WHERE id = ?", args: [media.id] })
  const latestDraft = await payload.update({
    collection: 'blog-posts', id: post.id, req: initialReq, draft: true, data: {
      title: 'Latest editorial draft',
      content: { root: { ...post.content!.root, children: [...post.content!.root.children, inlineUpload] } },
    },
  })
  const missingAlt = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...missingAlt, action: 'submit', key: 'submit-alt-' + runID })
  await assert.rejects(runEditorialCommand(reviewReq, { ...missingAlt, action: 'approve', key: 'approve-alt-' + runID }), /ALT description/)
  await payload.update({ collection: 'blog-posts', id: post.id, req: initialReq, draft: true, data: {
    content: { root: { ...latestDraft.content!.root, children: [
      ...post.content!.root.children,
      { ...inlineUpload, fields: { decorative: true } },
      { ...inlineUpload, fields: { alt: 'Isolated latiao machine housing' } },
    ] } },
  } })
  const updated = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...updated, action: 'submit', key: 'submit-decorative-' + runID })
  await runEditorialCommand(reviewReq, { ...updated, action: 'approve', key: 'approve-decorative-' + runID })
  const withdrawal = { ...updated, action: 'withdraw' as const, key: 'withdraw-' + runID, comments: 'Isolated withdrawal' }
  await assert.rejects(runEditorialCommand(reviewReq, withdrawal), /not authorized/)
  await assert.rejects(runEditorialCommand(publishReq, { ...withdrawal, comments: '' }), /WITHDRAWAL_REASON_REQUIRED/)
  const removed = await runEditorialCommand(publishReq, withdrawal)
  assert.equal(removed.status, 'withdrawn')
  assert.equal(removed.publishedVersionId, winner.publishedVersionId)
  assert.deepEqual(await runEditorialCommand(publishReq, withdrawal), removed)
  assert.equal(await getPublicBlogPost(payload, postSlug + '-next'), null)
  assert.equal(await getBlogRedirect(payload, postSlug), null)
  assert.equal(await publishCount(), 3)
  const newest = await payload.findByID({ collection: 'blog-posts', id: post.id, draft: true })
  assert.equal(newest.title, 'Latest editorial draft')
  assert.equal(Number((await observer.execute("SELECT COUNT(*) FROM blog_version_events WHERE review_status = 'withdrawn'")).rows[0][0]), 1)
  const version = { postId: post.id, versionId: await latest() }
  await runEditorialCommand(initialReq, { ...version, action: 'submit', key: 'submit-restored-' + runID })
  await runEditorialCommand(reviewReq, { ...version, action: 'approve', key: 'approve-restored-' + runID })
  await runEditorialCommand(publishReq, { ...version, action: 'publish', key: 'republish-' + runID })
  assert.equal((await getPublicBlogPost(payload, postSlug + '-next'))?.title, 'Latest editorial draft')

  const backupKey = Buffer.from(randomUUID().replaceAll('-', ''), 'ascii')
  const dump = new PassThrough()
  const chunks: Buffer[] = []
  const archived = pipeline(dump, createGzip(), encryptStream(backupKey), new Writable({
    write(chunk: Buffer, _encoding, done) { chunks.push(chunk); done() },
  }))
  await observer.execute('DROP TABLE acceptance_deferred')
  try {
    await dumpDatabase(observer, (chunk) => { dump.write(chunk) })
  } finally {
    dump.end()
    await archived
  }
  const restored = createClient({ url: pathToFileURL(join(dirname(fileURLToPath(database)), 'restored.sqlite')).href })
  try {
    await restored.executeMultiple(decryptBackup(Buffer.concat(chunks), backupKey))
    const tables = await observer.execute("SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'blog_%' OR name LIKE '_blog_%')")
    for (const { name } of tables.rows) {
      assert(typeof name === 'string' && /^_?[a-z_]+$/.test(name))
      const query = 'SELECT * FROM "' + name + '" ORDER BY rowid'
      assert.deepEqual((await restored.execute(query)).rows, (await observer.execute(query)).rows, name)
    }
    assert.equal((await restored.execute('PRAGMA integrity_check')).rows[0][0], 'ok')
    assert.equal((await restored.execute('PRAGMA foreign_key_check')).rows.length, 0)
    assert.equal((await restored.execute({ sql: 'SELECT title FROM blog_posts WHERE id = ? AND _status = ?', args: [post.id, 'published'] })).rows[0].title, 'Latest editorial draft')
  } finally {
    restored.close()
  }

  const integrity = await observer.execute('PRAGMA quick_check')
  assert.equal(integrity.rows[0][0], 'ok')
  console.log('PASS: permission, native drafts, review, publish, public version, replay, conflicts, independent audit, COMMIT rejection, rollback, retry, discarded receipt, concurrent replay, slug history, 45 planned IDs, repeated import, ALT, controlled withdrawal, encrypted backup/restore and SQLite integrity')
} finally {
  observer.close()
  await payload.destroy()
}
