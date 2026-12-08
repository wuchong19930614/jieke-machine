import { siteUrl } from '@/lib/previewPath'
import { blogSitemapCount } from '@/lib/server/blogSitemap'
import { sitemapIndex } from '@/lib/server/sitemapXml'

export const dynamic = 'force-dynamic'

export async function GET() {
  const base = siteUrl()
  const count = await blogSitemapCount().catch(() => {
    // Keep the existing site sitemap available while article storage is unreachable.
    console.error('Article sitemap unavailable')
    return 0
  })
  const shards = Array.from({ length: count }, (_, index) => base + '/blog-sitemap/' + (index + 1) + '.xml')
  return sitemapIndex([base + '/site-sitemap.xml', ...shards])
}
