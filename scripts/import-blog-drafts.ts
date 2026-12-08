import { getBlogPlan } from '../src/lib/blogEditorial'
import { localBlogFiles, privateBlogFiles } from '../src/lib/server/blogFiles'
import { saveBlogDraft } from '../src/lib/server/blogFileWorkflow'
import { BlogRepository } from '../src/lib/server/blogRepository'
import articles from './jieke-blog-article-plan-v1.0.2.json'

const token = process.env.JIEKE_TEST_BLOG_BLOB_TOKEN
const store = process.env.JIEKE_TEST_BLOG_BLOB_STORE_ID
const directory = process.env.BLOG_TRANSFER_DIRECTORY
const files = token && store && !directory ? privateBlogFiles(token, store) : directory && !token && !store ? localBlogFiles(directory) : null
if (!files || !process.argv.includes('--apply')) throw new Error('Specify an isolated file store and --apply')
const repo = new BlogRepository(files)
const actor = { id: 0, admin: false, editor: true }
const result = { created: [] as string[], skipped: [] as string[] }
for (const entry of articles) {
  const plan = getBlogPlan(entry.articleId)
  if (!plan || plan.productId !== entry.productId || plan.targetPageId !== entry.targetPageId) throw new Error('Article planning IDs mismatch')
  const existing = Object.values((await repo.state()).articles).find((post) => post.versions.at(-1)?.articleId === entry.articleId)
  if (existing) {
    result.skipped.push(entry.articleId)
    continue
  }
  await saveBlogDraft(repo, actor, {
    articleId: entry.articleId, slug: entry.articleId.toLowerCase(), title: entry.title, markdown: '',
    focusKeyword: entry.focusKeyword, supportingKeywords: entry.supportingKeywords.map((keyword) => ({ keyword })),
    key: 'planning-v1-0-2:' + entry.articleId,
  })
  result.created.push(entry.articleId)
}
console.log(JSON.stringify(result))
