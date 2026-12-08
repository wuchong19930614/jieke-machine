import type { MetadataRoute } from 'next'

import { getSettings } from '@/lib/data'
import { getPayloadClient } from '@/lib/payload'
import { siteUrl } from '@/lib/previewPath'
import { indexingAllowed } from '@/lib/seo'
import { blogCategoryCanIndex, blogCategoryPath, blogPath } from './blogPublic'

const SHARD_SIZE = 100
const indexable = { _status: { equals: 'published' as const }, noindex: { not_equals: true } }

export async function blogSitemapCount() {
  if (!indexingAllowed(await getSettings(false))) return 0
  const { totalDocs } = await (await getPayloadClient()).count({ collection: 'blog-posts', where: indexable })
  return Math.ceil(totalDocs / SHARD_SIZE)
}

export async function blogSitemapEntries(page: number): Promise<MetadataRoute.Sitemap | null> {
  if (!indexingAllowed(await getSettings(false))) return null
  const payload = await getPayloadClient()
  const base = siteUrl()
  const { docs } = await payload.find({
    collection: 'blog-posts', where: indexable, select: { slug: true, updatedAt: true },
    depth: 0, sort: 'id', limit: SHARD_SIZE, page,
  })
  if (!docs.length) return null
  const entries: MetadataRoute.Sitemap = docs.map((post) => ({ url: base + blogPath(post.slug), lastModified: post.updatedAt }))
  if (page === 1) {
    entries.unshift({ url: base + blogPath() })
    const { docs: categories } = await payload.find({
      collection: 'blog-categories', pagination: false, sort: 'id',
      where: { enabled: { equals: true }, allowIndexing: { equals: true } },
    })
    for (const category of categories) {
      if (await blogCategoryCanIndex(payload, category)) entries.push({ url: base + blogCategoryPath(category.slug) })
    }
  }
  return entries
}
