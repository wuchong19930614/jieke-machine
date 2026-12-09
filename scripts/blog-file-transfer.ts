import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { exportBlogBundle, restoreBlogBundle } from '../src/lib/server/blogBackupFiles'
import { localBlogFiles, privateBlogFiles } from '../src/lib/server/blogFiles'
import { exportLegacyBlog } from '../src/lib/server/blogLegacyExport'
import { BlogRepository } from '../src/lib/server/blogRepository'

const [, , operation, input, output] = process.argv
const token = process.env.JIEKE_TEST_BLOG_BLOB_TOKEN
const store = process.env.JIEKE_TEST_BLOG_BLOB_STORE_ID
const directory = process.env.BLOG_TRANSFER_DIRECTORY
if ((token || store) && (!token || !store || directory)) throw new Error('Specify one isolated file destination')
const repo = new BlogRepository(token && store ? privateBlogFiles(token, store) : directory ? localBlogFiles(directory) : null)
if (operation === 'legacy-export' && input && output) {
  const bundle = exportLegacyBlog(resolve(input))
  await writeFile(resolve(output), JSON.stringify(bundle), { flag: 'wx', mode: 0o600, encoding: 'utf8' })
  console.log('Legacy export complete. Articles: ' + Object.keys(bundle.state.articles).length)
} else if (operation === 'backup' && input && (directory || token)) {
  const bundle = await exportBlogBundle(repo)
  await writeFile(resolve(input), JSON.stringify(bundle), { flag: 'wx', mode: 0o600, encoding: 'utf8' })
  console.log('Backup complete. Articles: ' + Object.keys(bundle.state.articles).length)
} else if (operation === 'restore' && input && (directory || token) && output === '--apply') {
  console.log(await restoreBlogBundle(repo, JSON.parse(await readFile(resolve(input), 'utf8'))))
} else {
  throw new Error('Usage: blog-file-transfer.ts legacy-export <sqlite-copy> <new-backup.json> | backup <new-backup.json> | restore <backup.json> --apply')
}
