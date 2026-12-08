import type { Payload, Where } from 'payload'

const isPublished: Where = { _status: { equals: 'published' } }

export function blogPath(slug?: string) {
  return slug ? '/blog/' + slug + '/' : '/blog/'
}

export function blogCategoryPath(slug: string) {
  return '/blog/category/' + slug + '/'
}

export async function getPublicBlogPosts(payload: Payload, where: Where = {}, limit = 24, page = 1) {
  return payload.find({
    collection: 'blog-posts', draft: false, depth: 1, sort: ['-publishedAt', '-id'], limit, page,
    where: { and: [isPublished, where] },
  })
}

export async function getPublicBlogPost(payload: Payload, slug: string) {
  const { docs: [article] } = await getPublicBlogPosts(payload, { slug: { equals: slug } }, 1)
  return article ?? null
}

export async function getPublicBlogCategory(payload: Payload, slug: string) {
  const { docs: [category] } = await payload.find({
    collection: 'blog-categories', depth: 0, limit: 1,
    where: { slug: { equals: slug }, enabled: { equals: true } },
  })
  return category ?? null
}

export async function blogCategoryCanIndex(payload: Payload, category: {
  id: number; name: string; description: string; enabled?: boolean | null; allowIndexing?: boolean | null
}) {
  if (!category.enabled || !category.allowIndexing || !category.name.trim() || !category.description.trim()) return false
  const { totalDocs } = await payload.count({
    collection: 'blog-posts',
    where: { and: [isPublished, { category: { equals: category.id }, noindex: { not_equals: true } }] },
  })
  return totalDocs > 0
}

export async function getBlogRedirect(payload: Payload, slug: string) {
  const { docs: [claim] } = await payload.find({
    collection: 'blog-slug-claims', depth: 0, limit: 1,
    where: { slug: { equals: slug }, status: { equals: 'historical' } },
  })
  if (!claim) return null
  const { docs: [article] } = await getPublicBlogPosts(payload, { articleId: { equals: claim.articleId } }, 1)
  return article && article.slug !== slug ? blogPath(article.slug) : null
}
