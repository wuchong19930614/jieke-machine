import { getPayloadClient } from '../src/lib/payload'
import { importBlogDrafts } from '../src/lib/server/blogImport'
import articles from './jieke-blog-article-plan-v1.0.2.json'

if (!process.env.DATABASE_URI || !process.argv.includes('--apply')) {
  throw new Error('Set an explicit DATABASE_URI for the intended environment and pass --apply.')
}
const payload = await getPayloadClient()
try {
  const report = await importBlogDrafts(payload, articles)
  console.log(JSON.stringify(report, null, 2))
  if (report.conflicts.length || report.failed.length) process.exitCode = 1
} finally {
  await payload.destroy()
}
