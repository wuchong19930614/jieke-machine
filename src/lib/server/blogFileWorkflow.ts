import { APIError, type Payload } from 'payload'
import { getBlogPlan, normalizeBlogSlug, snapshotBlogVersion } from '@/lib/blogEditorial'
import { type BlogAction, type BlogFields, type BlogPermission, type BlogRepository, type BlogState, type BlogVersion } from './blogRepository'
import { digest } from './blogFiles'

export type BlogActor = { id: number; admin: boolean; editor: boolean }
export type BlogCommand = { action: BlogAction; postId: number; versionId: number; key: string; comments?: string; topicConfirmed?: boolean }
export type Draft = Omit<BlogFields, 'productId' | 'targetPageId' | 'legacy'> & { postId?: number; versionId?: number; markdown: string; key: string }

export async function blogActor(payload: Payload, id: number): Promise<BlogActor> {
  const user = await payload.findByID({ collection: 'users', id, depth: 0, overrideAccess: true })
  return { id, admin: user.role === 'admin', editor: user.role === 'admin' || (user.role === 'editor' && !user.editScope?.limited) }
}

export function permitted(state: BlogState, actor: BlogActor, action: BlogAction) {
  if (action === 'submit') return actor.editor
  const permission = action === 'publish' || action === 'withdraw' ? 'publish' : 'review'
  return state.grants[actor.id]?.includes(permission) === true
}

export function canReadBlog(state: BlogState, actor: BlogActor) {
  return actor.editor || Boolean(state.grants[actor.id]?.length)
}

export function blogMutation<T>(repo: BlogRepository, actor: BlogActor, operation: string, key: string, input: unknown, authorize: (state: BlogState) => boolean, change: (state: BlogState) => T | Promise<T>) {
  return repo.mutate(actor.id + ':' + operation + ':' + key, digest(JSON.stringify(input)), change, authorize)
}

export function setBlogGrant(repo: BlogRepository, actor: BlogActor, userId: number, grant: BlogPermission[], key: string) {
  return blogMutation(repo, actor, 'grant', key, [userId, grant], () => actor.admin, (state) => {
    state.grants[userId] = grant
    return { userId, grant }
  })
}

// Homepage placement is independent of the reviewed article snapshot.
export function setBlogHomeVisibility(repo: BlogRepository, actor: BlogActor, command: {
  postId: number; versionId: number; showOnHome: boolean; key: string
}) {
  const { postId, versionId, showOnHome, key } = command
  return blogMutation(repo, actor, 'home', key, [postId, versionId, showOnHome],
    (state) => actor.admin || permitted(state, actor, 'publish'), (state) => {
      const post = state.articles[postId]
      if (!post?.publicVersion) throw new APIError('ARTICLE_NOT_PUBLIC', 409)
      if (post.publicVersion !== versionId || !post.versions.some((item) => item.id === versionId)) {
        throw new APIError('VERSION_CONFLICT', 409)
      }
      post.showOnHome = showOnHome
      return { postId, versionId, showOnHome }
    })
}

export async function saveBlogDraft(repo: BlogRepository, actor: BlogActor, draft: Draft) {
  if (!actor.editor) throw new APIError('FORBIDDEN', 403)
  const { postId, versionId, markdown, key, ...fields } = draft
  const plan = getBlogPlan(fields.articleId)
  const slug = normalizeBlogSlug(fields.slug)
  if (!plan || !slug) throw new APIError('INVALID_ARTICLE_ID_OR_SLUG', 400)
  const body = await repo.storeBody(markdown)
  const now = new Date().toISOString()

  return blogMutation(repo, actor, 'save', key, [draft], () => actor.editor, (state) => {
    const articles = Object.values(state.articles)
    const article = postId ? state.articles[postId] : undefined
    if ((postId && !article) || article?.versions.at(-1)?.id !== versionId) throw new APIError('VERSION_CONFLICT', 409)
    if (articles.some((other) => other.id !== postId && other.versions.at(-1)?.articleId === fields.articleId) ||
        (article && article.versions.at(-1)?.articleId !== fields.articleId)) throw new APIError('ARTICLE_ID_CONFLICT', 409)
    if ((Object.hasOwn(state.slugClaims, slug) && state.slugClaims[slug] !== postId) ||
        articles.some((other) => other.id !== postId && other.versions.at(-1)?.slug === slug)) throw new APIError('SLUG_CONFLICT', 409)
    const id = article?.id ?? Math.max(0, ...articles.map((item) => item.id)) + 1
    const version = Math.max(0, ...articles.flatMap((item) => item.versions.map((item) => item.id))) + 1
    const next: BlogVersion = { ...fields, slug, id: version, body, createdAt: now, productId: plan.productId, targetPageId: plan.targetPageId }
    state.articles[id] = { ...article, id, versions: [...(article?.versions ?? []), next] }
    return { postId: id, versionId: version }
  })
}

export function latestReview(state: BlogState, postId: number, versionId: number) {
  return state.events.filter((event) => event.postId === postId && event.versionId === versionId && event.status !== 'withdrawn').at(-1)
}

export function runBlogCommand(repo: BlogRepository, actor: BlogActor, command: BlogCommand, validate: (candidate: BlogVersion, state: BlogState, body: string) => Promise<void>) {
  const { action, postId, versionId, key, comments, topicConfirmed } = command
  const now = new Date().toISOString()
  return blogMutation(repo, actor, action, key, [postId, versionId, comments ?? '', topicConfirmed === true], (state) => permitted(state, actor, action), async (state) => {
    const post = state.articles[postId]
    const candidate = post?.versions.at(-1)
    if (!candidate || candidate.id !== versionId) throw new APIError('VERSION_CONFLICT', 409)
    const publicVersion = post.versions.find((item) => item.id === post.publicVersion)
    const checked = action === 'withdraw' ? publicVersion : candidate
    if (!checked) throw new APIError('ARTICLE_NOT_PUBLIC', 409)
    const body = await repo.body(checked.body)
    const { contentHash, snapshot } = snapshotBlogVersion({ ...checked, content: body })
    const event = latestReview(state, postId, versionId)
    let status: string, publicUrl: string | undefined, publishedVersionId: number | undefined

    if (action === 'withdraw') {
      if (!comments?.trim()) throw new APIError('WITHDRAWAL_REASON_REQUIRED', 400)
      post.publicVersion = undefined
      post.showOnHome = false
      publishedVersionId = checked.id
      publicUrl = '/blog/' + checked.slug + '/'
      status = 'withdrawn'
    } else if (action === 'publish') {
      if (event?.status !== 'approved' || event.hash !== contentHash) throw new APIError('APPROVED_SNAPSHOT_REQUIRED', 409)
      await validate(candidate, state, body)
      if (Object.hasOwn(state.slugClaims, candidate.slug) && state.slugClaims[candidate.slug] !== postId) throw new APIError('SLUG_CONFLICT', 409)
      post.publicVersion = versionId
      post.publishedAt ??= now
      post.releasedAt = now
      state.slugClaims[candidate.slug] = postId
      publishedVersionId = versionId
      publicUrl = '/blog/' + candidate.slug + '/'
      status = 'published'
    } else {
      if (action === 'submit' ? Boolean(event) : event?.status !== 'pending-review') throw new APIError('INVALID_REVIEW_TRANSITION', 409)
      if (action === 'reject' && !comments?.trim()) throw new APIError('REJECTION_REASON_REQUIRED', 400)
      if (action === 'approve') {
        if (getBlogPlan(candidate.articleId)?.pendingTopicReview && !topicConfirmed) throw new APIError('TOPIC_REVIEW_REQUIRED', 409)
        await validate(candidate, state, body)
      }
      status = action === 'submit' ? 'pending-review' : action === 'approve' ? 'approved' : 'rejected'
    }

    state.events.push({ postId, versionId, actor: actor.id, status, at: now, hash: contentHash, comments, topicConfirmed, publishedVersionId, publicUrl, legacySnapshot: snapshot })
    return { postId, versionId, status, publishedVersionId, publicUrl }
  })
}
