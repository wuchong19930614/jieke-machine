import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const address = process.env.NEXT_PUBLIC_SITE_URL
const database = process.env.DATABASE_URI
assert(address && /^http:\/\/127\.0\.0\.1:\d+$/.test(address), 'Use a loopback HTTP server')
assert(database && /[/\\]build-[a-zA-Z0-9]+[/\\]preview\.db$/.test(realpathSync(fileURLToPath(database))), 'Use a dedicated build snapshot database')
assert(process.env.BLOG_LOCAL_DIRECTORY && !process.env.BLOG_BLOB_READ_WRITE_TOKEN && !process.env.DATABASE_AUTH_TOKEN, 'Use local article files only')

const { getPayloadClient } = await import('../src/lib/payload')
const payload = await getPayloadClient()
const password = randomUUID()
const prepare = async () => {
  assert.equal((await payload.count({ collection: 'users' })).totalDocs, 0, 'Acceptance expects a fresh fixture database')
  for (let index = 1; index <= 4; index++) {
    const product = await payload.create({ collection: 'products', data: {
      name: 'QA equipment ' + index, productCode: '3', slug: index === 4 ? 'spicy-bar-production-line' : 'blog-qa-product-' + index,
      _status: 'published',
    } })
    assert.equal(product.id, index)
  }
  const image = await sharp({ create: { width: 80, height: 48, channels: 3, background: '#9ba' } }).png().toBuffer()
  const media = await payload.create({ collection: 'media', data: { alt: 'Test production line' }, file: {
    name: 'blog-qa-fixture.png', mimetype: 'image/png', size: image.length, data: image,
  } })
  await payload.updateGlobal({ slug: 'site-settings', data: { allowIndexing: true } })
  const roles = ['admin', 'editor', 'sales', 'sales'] as const
  const users = []
  for (let index = 0; index < roles.length; index++) {
    const email = 'blog-qa-' + index + '@example.test'
    const user = await payload.create({ collection: 'users', data: { email, password, role: roles[index] } })
    users.push({ email, id: user.id })
  }
  return { media, users }
}

const { media, users } = await prepare().finally(() => payload.destroy())
async function request(path: string, options: RequestInit = {}) {
  return fetch(address + path, { ...options, redirect: 'manual', signal: AbortSignal.timeout(20_000) })
}
async function login(email: string) {
  const response = await request('/api/cms/users/login/', { method: 'POST', headers: { origin: address!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }) })
  assert.equal(response.status, 200, 'CMS login')
  const cookie = response.headers.getSetCookie().find((item) => item.startsWith('jieke-token='))
  assert.ok(cookie, 'CMS login cookie')
  return cookie.split(';')[0]
}
async function edit(cookie: string, body: Record<string, unknown>, status = 200) {
  const response = await request('/api/blog/editorial/', { method: 'POST', headers: { cookie, origin: address!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: randomUUID(), ...body }) })
  const result = await response.json()
  assert.equal(response.status, status, JSON.stringify(result))
  return result
}

const [admin, editor, reviewer, publisher] = await Promise.all(users.map((user) => login(user.email)))
assert.equal((await request('/api/blog/editorial/')).status, 401)
assert.equal((await request('/admin/blog/', { headers: { cookie: admin } })).status, 200, 'Article admin view')
await edit(admin, { action: 'grant', userId: users[2].id, grant: ['review'] })
await edit(admin, { action: 'grant', userId: users[3].id, grant: ['publish'] })
const category = await edit(editor, { action: 'category', name: 'QA Category', slug: 'qa-category', description: 'QA introduction', sortOrder: 0, enabled: true, allowIndexing: true })
const fields = {
  title: 'QA Article', articleId: 'ART001', slug: 'qa-old', category: category.id, primaryProduct: 4,
  coverImage: media.id, coverAlt: 'Illustrated machine', excerpt: 'QA article excerpt', author: 'QA author',
  seoTitle: 'QA article SEO', seoDescription: 'QA article metadata',
  markdown: '## QA body\n\n| Machine | Value |\n| --- | --- |\n| Press | 10 |\n\n### FAQ\n\nHow does it work?',
}
const draft = await edit(editor, { action: 'save', ...fields })
const ids = { postId: draft.postId, versionId: draft.versionId }
assert.equal((await request('/blog/qa-old/')).status, 404)
assert.equal((await request('/blog/qa-old/?preview=1')).status, 404)
const preview = await request('/blog/qa-old/?preview=1', { headers: { cookie: editor, 'Sec-Fetch-Site': 'same-origin' } })
assert.equal(preview.status, 200)
assert.match(await preview.text(), /noindex/)
await edit(editor, { ...ids, action: 'submit' })
await edit(editor, { ...ids, action: 'approve' }, 403)
await edit(reviewer, { ...ids, action: 'approve' })
const publication = { ...ids, key: randomUUID(), action: 'publish' }
await edit(reviewer, publication, 403)
assert.deepEqual(await edit(publisher, publication), await edit(publisher, publication))
assert.equal((await request('/blog/qa-old/')).status, 200)

const next = await edit(editor, { ...fields, ...ids, action: 'save', slug: 'qa-article', title: 'QA revised' })
const newIDs = { postId: next.postId, versionId: next.versionId }
await edit(editor, { ...newIDs, action: 'submit' })
await edit(reviewer, { ...newIDs, action: 'approve' })
await edit(publisher, { ...newIDs, action: 'publish' })
await edit(publisher, publication)
assert.equal((await request('/blog/qa-old/')).status, 301)
const article = await request('/blog/qa-article/')
const html = await article.text()
assert.equal(article.status, 200)
for (const value of ['QA revised', 'QA article SEO', 'QA article metadata', 'rel="canonical"', 'og:type', 'Illustrated machine', '"@type":"Article"', 'FAQ', '<table', '/products/spicy-bar-production-line/']) assert.ok(html.includes(value), value)
assert.match(await (await request('/blog/category/qa-category/')).text(), /QA revised/)
assert.match(await (await request('/sitemap.xml')).text(), /blog-sitemap\/1.xml/)
assert.match(await (await request('/blog-sitemap/1.xml')).text(), /blog\/qa-article\//)
assert.doesNotMatch(await (await request('/robots.txt')).text(), /Disallow: \/\s*$/m)

for (const path of ['/', '/about/', '/products/', '/products/spicy-bar-production-line/', '/case-studies/', '/contact/', '/admin/login/', '/site-sitemap.xml']) {
  const response = await request(path)
  assert.equal(response.status, 200, path)
  await response.body?.cancel()
}

await edit(publisher, { ...newIDs, action: 'withdraw', comments: 'QA withdrawal' })
assert.equal((await request('/blog/qa-article/')).status, 404)
assert.doesNotMatch(await (await request('/sitemap.xml')).text(), /blog-sitemap/)
const records = await request('/api/blog/editorial/?postId=' + next.postId, { headers: { cookie: editor, 'Sec-Fetch-Site': 'same-origin' } })
const history = await records.json()
assert.equal(history.post.versions.length, 2)
assert.equal(history.events.filter((item: { status: string }) => item.status === 'published').length, 2)
assert.equal(history.events.at(-1).status, 'withdrawn')

// Keep one explicit local fixture available for desktop/mobile layout checks.
const display = await edit(editor, { ...fields, ...newIDs, action: 'save', slug: 'qa-article' })
await edit(editor, { ...display, action: 'submit' })
await edit(reviewer, { ...display, action: 'approve' })
await edit(publisher, { ...display, action: 'publish' })
console.log('PASS: real HTTP authentication, editorial permissions, versions, preview, release, 301, SEO, withdrawal and original-site routes')
