import { cache } from 'react'
import type { Payload } from 'payload'
import { blogRepository, type BlogState } from './blogRepository'

export const readBlog = cache(() => blogRepository().state())

export function blogPath(slug?: string) {
  return slug ? '/blog/' + slug + '/' : '/blog/'
}

export function blogCategoryPath(slug: string) {
  return '/blog/category/' + slug + '/'
}

export function publicVersions(state: BlogState, homeOnly = false) {
  return Object.values(state.articles).flatMap((article) => {
    if (homeOnly && !article.showOnHome) return []
    const version = article.versions.find((item) => item.id === article.publicVersion)
    return version ? [{ ...version, id: article.id, publishedAt: article.publishedAt, updatedAt: article.releasedAt ?? version.createdAt }] : []
  })
}

export async function getPublicBlogPosts(payload: Payload, filter: { category?: number; ids?: number[]; homeOnly?: boolean } = {}, limit = filter.homeOnly ? Number.MAX_SAFE_INTEGER : 24, page = 1) {
  const list = publicVersions(await readBlog(), filter.homeOnly).filter((item) =>
    (filter.category === undefined || item.category === filter.category) && (!filter.ids || filter.ids.includes(item.id)))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || b.id - a.id)
  const totalPages = Math.ceil(list.length / limit)
  const docs = await Promise.all(list.slice((page - 1) * limit, page * limit).map(async (item) => ({
    ...item, coverImage: item.coverImage ? await payload.findByID({ collection: 'media', id: item.coverImage, disableErrors: true, depth: 0 }) : null,
  })))
  return { docs, totalPages, hasPrevPage: page > 1, hasNextPage: page < totalPages }
}

export async function getBlogArticle(payload: Payload, slug: string, preview: boolean) {
  const state = await readBlog()
  const post = preview ? Object.values(state.articles).map((article) => {
    const version = article.versions.at(-1)
    return version ? { ...version, id: article.id, publishedAt: article.publishedAt, updatedAt: version.createdAt } : null
  }).find((item) => item?.slug === slug) : publicVersions(state).find((item) => item.slug === slug)
  if (!post) return null
  const [markdown, cover, products] = await Promise.all([
    blogRepository().body(post.body),
    post.coverImage ? payload.findByID({ collection: 'media', id: post.coverImage, disableErrors: true, depth: 0 }) : null,
    payload.find({ collection: 'products', draft: false, depth: 0, pagination: false, where: {
      id: { in: [post.primaryProduct, ...(post.relatedProducts ?? [])].filter((id): id is number => Boolean(id)) },
      _status: { equals: 'published' },
    }, select: { name: true, slug: true } }),
  ])
  return { ...post, markdown, coverImage: cover, products: products.docs }
}

export async function getPublicBlogCategory(slug: string) {
  return Object.values((await readBlog()).categories).find((item) => item.enabled && item.slug === slug)
}

export async function blogCategoryCanIndex(category: { id: number; name: string; description: string; enabled?: boolean | null; allowIndexing?: boolean | null }) {
  return Boolean(category.enabled && category.allowIndexing && category.name.trim() && category.description.trim() &&
    publicVersions(await readBlog()).some((post) => post.category === category.id && !post.noindex))
}

export async function getBlogRedirect(slug: string) {
  const state = await readBlog()
  const id = Object.hasOwn(state.slugClaims, slug) ? state.slugClaims[slug] : undefined
  const post = id && publicVersions(state).find((item) => item.id === id)
  return post && post.slug !== slug ? blogPath(post.slug) : null
}
