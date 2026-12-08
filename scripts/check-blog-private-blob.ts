import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { del, list } from '@vercel/blob'
import { privateBlogFiles } from '../src/lib/server/blogFiles'
import { BlogRepository } from '../src/lib/server/blogRepository'
import { runBlogCommand, saveBlogDraft, setBlogGrant } from '../src/lib/server/blogFileWorkflow'
import { publicVersions } from '../src/lib/server/blogPublic'

const token = process.env.JIEKE_TEST_BLOG_BLOB_TOKEN
const store = process.env.JIEKE_TEST_BLOG_BLOB_STORE_ID
if (!process.argv.includes('--run') || !token || !store ||
    token === process.env.BLOG_BLOB_READ_WRITE_TOKEN || token === process.env.BLOB_READ_WRITE_TOKEN ||
    store === process.env.BLOG_BLOB_STORE_ID) throw new Error('An explicitly designated private test Blob store and --run are required')

const prefix = 'blog-validation/' + randomUUID() + '/'
const files = privateBlogFiles(token, store, prefix)
const writer = new BlogRepository(files)
const observer = new BlogRepository(privateBlogFiles(token, store, prefix))
const editor = { id: 1, admin: true, editor: true }
const publisher = { id: 2, admin: false, editor: false }
const validate = async () => {}
try {
  assert.equal(await files.write('probe.json', '1', null), true)
  const first = await files.read('probe.json')
  assert.ok(first)
  assert.equal(await files.write('probe.json', '2', first.etag), true)
  assert.equal(await files.write('probe.json', '3', first.etag), false)
  assert.equal((await files.read('probe.json'))?.text, '2')

  const saved = await saveBlogDraft(writer, editor, {
    articleId: 'ART001', title: 'Blob transaction fixture', slug: 'blob-fixture', markdown: '# Fixture', key: randomUUID(),
  })
  await setBlogGrant(writer, editor, publisher.id, ['review', 'publish'], randomUUID())
  await runBlogCommand(writer, editor, { ...saved, action: 'submit', key: randomUUID() }, validate)
  await runBlogCommand(writer, publisher, { ...saved, action: 'approve', key: randomUUID() }, validate)
  let cut = false
  const broken = new BlogRepository({
    read: (path) => cut ? Promise.reject(new Error('Simulated client disconnect')) : files.read(path),
    async write(path, text, expected) {
      const accepted = await files.write(path, text, expected)
      if (accepted && path === 'current.json') {
        cut = true
        throw new Error('Simulated unavailable commit response')
      }
      return accepted
    },
  })
  const command = { ...saved, action: 'publish', key: randomUUID() } as const
  await assert.rejects(runBlogCommand(broken, publisher, command, validate), /COMMIT_OUTCOME_UNKNOWN/)
  assert.equal(publicVersions(await observer.state())[0].slug, 'blob-fixture')
  const results = await Promise.all([runBlogCommand(observer, publisher, command, validate), runBlogCommand(writer, publisher, command, validate)])
  assert.deepEqual(results[0], results[1])
  assert.equal((await observer.state()).events.filter((item) => item.status === 'published').length, 1)
  console.log('PASS: private Blob ETag, independent commit read, lost response and same-key concurrent retry')
} finally {
  for (let round = 0; round < 10; round++) {
    const { blobs } = await list({ token, prefix, limit: 100 })
    if (!blobs.length) break
    await del(blobs.map((blob) => blob.url), { token })
  }
  assert.equal((await list({ token, prefix })).blobs.length, 0)
}
