import { revalidatePath } from 'next/cache'
import { APIError } from 'payload'
import { z } from 'zod'

import { normalizeBlogSlug } from '@/lib/blogEditorial'
import { getPayloadClient } from '@/lib/payload'
import { checkStaff } from '@/lib/staffAuth'
import { blogActor, blogMutation, canReadBlog, runBlogCommand, saveBlogDraft, setBlogGrant, setBlogHomeVisibility } from '@/lib/server/blogFileWorkflow'
import { blogRepository } from '@/lib/server/blogRepository'
import { validateBlogRelease } from '@/lib/server/blogReleaseChecks'

const id = z.number().int().positive()
const key = z.string().min(8).max(120).regex(/^[a-zA-Z0-9:_-]+$/)
const short = z.string().trim().max(500)
const size = z.number().int().min(10).max(120)
const style = z.object({
  size: size.optional(), sizeMobile: size.optional(), color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  weight: z.union([z.literal(400), z.literal(700)]).optional(),
  opacity: z.number().int().min(10).max(100).optional(),
  font: z.enum(['system', 'barlow', 'barlow-condensed', 'inter', 'montserrat', 'open-sans']).optional(),
}).strict().optional()
const schemas = z.union([
  z.object({
    action: z.enum(['submit', 'approve', 'reject', 'publish', 'withdraw']),
    postId: id, versionId: id, key, comments: z.string().max(2000).optional(), topicConfirmed: z.boolean().optional(),
  }).strict(),
  z.object({
    action: z.literal('save'), postId: id.optional(), versionId: id.optional(), key,
    articleId: short, title: short.min(1), slug: short,
    typography: z.object({ title: style, excerpt: style, author: style, markdown: style }).strict().optional(),
    markdown: z.string().max(262144), excerpt: short.optional(), author: short.optional(),
    coverImage: id.optional(), coverAlt: short.optional(), category: id.optional(), primaryProduct: id.optional(),
    relatedProducts: z.array(id).max(50).optional(), relatedArticles: z.array(id).max(50).optional(),
    seoTitle: short.optional(), seoDescription: short.optional(), focusKeyword: short.optional(),
    supportingKeywords: z.array(z.object({ keyword: short })).max(100).optional(), noindex: z.boolean().optional(),
  }).strict(),
  z.object({
    action: z.literal('category'), id: id.optional(), key,
    typography: z.object({ name: style, description: style }).strict().optional(),
    name: short.min(1), slug: short, description: short, enabled: z.boolean(), seoTitle: short.optional(), seoDescription: short.optional(),
    allowIndexing: z.boolean(), sortOrder: z.number().int().min(0), updatedAt: z.iso.datetime().optional(),
  }).strict(),
  z.object({ action: z.literal('home'), postId: id, versionId: id, showOnHome: z.boolean(), key }).strict(),
  z.object({ action: z.literal('grant'), userId: id, key, grant: z.array(z.enum(['review', 'publish'])).max(2) }).strict(),
])

export const dynamic = 'force-dynamic'
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function handle(request: Request, write: boolean) {
  const payload = await getPayloadClient()
  if (write && request.headers.get('origin') !== new URL(payload.config.serverURL).origin) return json({ code: 'FORBIDDEN_ORIGIN' }, 403)
  const staff = await checkStaff(payload, request.headers, ['admin', 'editor', 'developer', 'sales'])
  if (!staff.ok) return json({ code: staff.code }, staff.status)

  try {
    const repo = blogRepository()
    const actor = await blogActor(payload, Number(staff.user.id))
    if (!write) {
      const state = await repo.state()
      if (!canReadBlog(state, actor)) return json({ code: 'FORBIDDEN' }, 403)
      const url = new URL(request.url)
      const postId = Number(url.searchParams.get('postId'))
      const versionId = Number(url.searchParams.get('versionId'))
      const post = state.articles[postId]
      if (postId) {
        const version = versionId ? post?.versions.find((item) => item.id === versionId) : post?.versions.at(-1)
        if (!version || !post) return json({ code: 'NOT_FOUND' }, 404)
        return json({ post, version, markdown: await repo.body(version.body), events: state.events.filter((item) => item.postId === postId) })
      }
      const [products, media, users] = await Promise.all([
        payload.find({ collection: 'products', depth: 0, draft: false, pagination: false, where: { _status: { equals: 'published' } }, select: { name: true, slug: true } }),
        payload.find({ collection: 'media', depth: 0, limit: 100, sort: '-id', select: { url: true, alt: true, usage: true, mimeType: true, filename: true } }),
        actor.admin ? payload.find({ collection: 'users', depth: 0, pagination: false, select: { name: true, email: true } }) : null,
      ])
      return json({
        actor, grants: actor.admin ? state.grants : { [actor.id]: state.grants[actor.id] },
        articles: Object.values(state.articles).map(({ id, versions, publicVersion }) => ({ id, current: versions.at(-1), publicVersion })),
        categories: Object.values(state.categories), products: products.docs, media: media.docs, users: users?.docs,
      })
    }

    const parsed = schemas.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ code: 'INVALID_COMMAND' }, 400)
    const command = parsed.data
    switch (command.action) {
      case 'save': {
        const { action: _, ...draft } = command
        return json(await saveBlogDraft(repo, actor, draft))
      }
      case 'home': {
        const result = await setBlogHomeVisibility(repo, actor, command)
        revalidatePath('/')
        return json(result)
      }
      case 'grant':
        if (!actor.admin) return json({ code: 'FORBIDDEN' }, 403)
        await payload.findByID({ collection: 'users', id: command.userId, depth: 0 })
        return json(await setBlogGrant(repo, actor, command.userId, command.grant, command.key))
      case 'category': {
        const { action: _, key, id, updatedAt: expectedUpdatedAt, ...fields } = command
        const slug = normalizeBlogSlug(fields.slug)
        if (!slug) return json({ code: 'INVALID_SLUG' }, 400)
        const result = await blogMutation(repo, actor, 'category', key, command, () => actor.editor, (state) => {
          const categories = Object.values(state.categories)
          const old = id ? state.categories[id] : undefined
          if ((id && !old) || old?.updatedAt !== expectedUpdatedAt) throw new APIError('VERSION_CONFLICT', 409)
          if (categories.some((item) => item.slug === slug && item.id !== id)) throw new APIError('SLUG_CONFLICT', 409)
          const nextId = id ?? Math.max(0, ...categories.map((item) => item.id)) + 1
          const updatedAt = new Date(old ? Math.max(Date.now(), Date.parse(old.updatedAt) + 1) : Date.now()).toISOString()
          const category = { ...fields, slug, id: nextId, createdAt: old?.createdAt ?? updatedAt, updatedAt }
          state.categories[nextId] = category
          return category
        })
        revalidatePath('/blog', 'layout')
        revalidatePath('/sitemap.xml')
        return json(result)
      }
      default: {
        const result = await runBlogCommand(repo, actor, command, (version, state, body) => validateBlogRelease(payload, version, state, body))
        if (result.status === 'published' || result.status === 'withdrawn') {
          revalidatePath('/')
          revalidatePath('/blog', 'layout')
          revalidatePath('/sitemap.xml')
        }
        return json(result)
      }
    }
  } catch (error) {
    // Storage errors can carry request metadata. Never include raw SDK errors in admin output or logs.
    const status = error instanceof APIError ? error.status : 500
    if (status >= 500) payload.logger.error({ msg: 'Blog file editorial operation failed', status })
    return json({ code: error instanceof APIError ? error.message : 'EDITORIAL_REQUEST_FAILED' }, status)
  }
}

export const GET = (request: Request) => handle(request, false)
export const POST = (request: Request) => handle(request, true)
