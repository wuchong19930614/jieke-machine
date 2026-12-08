import type { MetadataRoute } from 'next'

import { getSettings } from '@/lib/data'
import { siteUrl } from '@/lib/previewPath'
import { indexingAllowed } from '@/lib/seo'
import { blogCategoryCanIndex, blogCategoryPath, blogPath, publicVersions, readBlog } from './blogPublic'

const SHARD_SIZE = 100

export async function blogSitemapCount() {
  if (!indexingAllowed(await getSettings(false))) return 0
  return Math.ceil(publicVersions(await readBlog()).filter((post) => !post.noindex).length / SHARD_SIZE)
}

export async function blogSitemapEntries(page: number): Promise<MetadataRoute.Sitemap | null> {
  if (!indexingAllowed(await getSettings(false))) return null
  const state = await readBlog()
  const base = siteUrl()
  const docs = publicVersions(state).filter((post) => !post.noindex).sort((a, b) => a.id - b.id)
    .slice((page - 1) * SHARD_SIZE, page * SHARD_SIZE)
  if (!docs.length) return null
  const entries: MetadataRoute.Sitemap = docs.map((post) => ({ url: base + blogPath(post.slug), lastModified: post.updatedAt }))
  if (page === 1) {
    entries.unshift({ url: base + blogPath() })
    for (const category of Object.values(state.categories)) {
      if (await blogCategoryCanIndex(category)) entries.push({ url: base + blogCategoryPath(category.slug) })
    }
  }
  return entries
}
