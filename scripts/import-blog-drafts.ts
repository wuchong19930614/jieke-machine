import { getPayloadClient } from '../src/lib/payload'
import { importBlogDrafts } from '../src/lib/server/blogImport'
import { initializeBlogMappings } from '../src/lib/server/blogMapping'
import articles from './jieke-blog-article-plan-v1.0.2.json'

if (!process.env.DATABASE_URI || !process.argv.includes('--apply')) {
  throw new Error('Set an explicit DATABASE_URI for the intended environment and pass --apply.')
}
const payload = await getPayloadClient()
try {
  const mappingArgument = process.argv.find((value) => value.startsWith('--verifier-id='))
  if (mappingArgument) {
    const verifierId = Number(mappingArgument.split('=')[1])
    if (!Number.isSafeInteger(verifierId) || verifierId < 1) throw new Error('Invalid administrator verifier ID')
    console.log(JSON.stringify(await initializeBlogMappings(payload, verifierId), null, 2))
  }
  const report = await importBlogDrafts(payload, articles)
  console.log(JSON.stringify(report, null, 2))
  if (report.conflicts.length || report.failed.length) process.exitCode = 1
} finally {
  await payload.destroy()
}
