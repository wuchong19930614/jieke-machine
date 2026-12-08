import { sitemapUrls } from '@/lib/server/sitemapXml'
import entries from './entries'

export const dynamic = 'force-dynamic'

export async function GET() {
  return sitemapUrls(await entries())
}
