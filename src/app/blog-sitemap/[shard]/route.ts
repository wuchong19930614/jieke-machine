import { blogSitemapEntries } from '@/lib/server/blogSitemap'
import { sitemapUrls } from '@/lib/server/sitemapXml'

export const dynamic = 'force-dynamic'

export async function GET(_request: Request, { params }: { params: Promise<{ shard: string }> }) {
  const page = (await params).shard.match(/^([1-9][0-9]{0,5})\.xml$/)?.[1]
  const entries = page ? await blogSitemapEntries(Number(page)) : null
  return entries ? sitemapUrls(entries) : new Response(null, { status: 404 })
}
