import { mkdtemp, rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { prepareAssignment, preserveLegacyGroup, saveAssignment } from '@/hooks/productAssignment'
import { stageLine, storeLine } from '@/hooks/lineSettings'
import { catalogLinks, lineLayout, activeCategories, blankLine, catalogSchema, layoutFor } from '@/lib/productionLines'
import seed from '@/lib/server/lineSeed.json'
import { current, lineFiles, commitCatalog } from '@/lib/server/lineStore'
import { GET, POST } from '@/app/api/production-lines/route'
import { Workflow, LineVideos, Equipment } from '@/components/LineModules'
import { LineDirectory } from '@/components/LineDirectory'

const fixtures = vi.hoisted(() => [
  { id: 11, category: 'production-lines', name: 'New name', slug: 'renamed' },
  { id: 22, category: 'standalone-machine', name: 'Cutter', slug: 'cutter' },
])
vi.mock('@/lib/data', () => ({ getProducts: async () => fixtures }))
vi.mock('@/lib/payload', () => ({
  getPayloadClient: async () => ({
    config: { serverURL: 'https://example.com' },
    findGlobal: async () => ({ listTexts: { productionLinesStyle: {
      listGroups: { 'line-garlic-processing-lines': { title: 'Garlic Systems' } },
    } } }),
    find: async () => ({ docs: fixtures }),
    count: async () => ({ totalDocs: 0 }),
  }),
}))
vi.mock('@/lib/staffAuth', () => ({
  checkStaff: async (_: unknown, headers: Headers, roles: string[]) => {
    const role = headers.get('test-user') === '1' ? 'admin' : headers.get('test-user')
    return role && roles.includes(role)
      ? { ok: true, user: { id: 1, role } }
      : { ok: false, code: 'FORBIDDEN', status: 403 }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/components/client/VideoEmbed', () => ({ VideoEmbed: ({ title }: { title: string }) => title }))
vi.mock('@/lib/seo', () => ({ breadcrumbJsonLd: vi.fn(), JsonLd: () => null }))
it('groups the public directory without replacing the original child links', async () => {
  const initial = command()
  initial.catalog.categories[0].description = 'Fresh produce description'
  await commitCatalog(lineFiles()!, '1', initial)
  const html = renderToStaticMarkup(await LineDirectory({}))
  expect(html).toContain('Fresh produce description')
  expect(html.indexOf(seed[1].slug)).toBeGreaterThan(html.indexOf(seed[0].slug))
  expect(html.indexOf(seed[1].slug)).toBeLessThan(html.indexOf(seed[3].slug))
  expect(html).toContain('/products/renamed')
  expect(html).not.toContain('/products/cutter')
})

it('assigns new product IDs, keeps drafts private, and clears machine membership', async () => {
  const files = lineFiles()!
  const first = command()
  first.catalog.lines[11].steps = [{ name: 'Private', image: null, description: '', branches: [] }]
  await commitCatalog(files, '1', { ...first, scope: 'categories' })
  const assign = async (revision: number, category: string | null, status: string, id = 11, create = false) => {
    const context = {}
    const req = { user: { collection: 'users', role: 'admin', id: 1 } }
    const data = {
      category: category ? 'production-lines' : 'standalone-machine',
      lineAssignment: { revision, category },
    }
    await prepareAssignment({ data, context, req, originalDoc: create ? undefined : { id } } as unknown as Parameters<
      typeof prepareAssignment
    >[0])
    expect(data).not.toHaveProperty('lineAssignment')
    await saveAssignment({ doc: { id, _status: status }, context, req } as unknown as Parameters<
      typeof saveAssignment
    >[0])
  }
  await assign(1, seed[3].id, 'draft')
  expect((await current(files)).state.published?.lines[11]).toBeUndefined()
  await expect(assign(1, seed[3].id, 'published')).rejects.toThrow()
  await assign(2, seed[3].id, 'published')
  const { state } = await current(files)
  expect(state.published?.lines[11]).toMatchObject({ category: seed[3].id, steps: [] })
  expect(state.draft.lines[11].steps[0].name).toBe('Private')
  await assign(3, null, 'published')
  expect((await current(files)).state.published?.lines[11].category).toBeNull()
  await assign(4, seed[0].id, 'published', 33, true)
  expect((await current(files)).state.published?.lines[33].category).toBe(seed[0].id)
})

const catalog = () => catalogSchema.parse({ categories: seed, lines: { 11: { ...blankLine(), category: seed[0].id } } })
const command = () => ({ revision: 0, key: randomUUID(), publish: true, catalog: catalog() })
let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'line-store-'))
  vi.stubEnv('VERCEL', '')
  vi.stubEnv('LINES_LOCAL_DIRECTORY', dir)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(dir, { recursive: true })
})

it('seeds three groups and eight children, respects sibling order and disabled ancestors', () => {
  const { categories } = catalog()
  expect(activeCategories(categories)).toHaveLength(11)
  expect(categories.filter((c) => !c.parent)).toHaveLength(3)
  categories[0].enabled = false
  expect(activeCategories(categories)).toHaveLength(8)
  expect(activeCategories(categories.reverse())[0].name).toBe('Food Drying Production Lines')
})
it('rejects cycles, duplicate slugs, dangling products and invalid videos', () => {
  for (const mutate of [
    (c: ReturnType<typeof catalog>) => (c.categories[0].parent = c.categories[1].id),
    (c: ReturnType<typeof catalog>) => (c.categories[1].slug = c.categories[0].slug),
    (c: ReturnType<typeof catalog>) => (c.lines[11].category = 'missing'),
    (c: ReturnType<typeof catalog>) =>
      c.lines[11].videos.push({ name: 'Video', image: null, url: 'https://example.com', visible: true }),
  ]) {
    const c = catalog()
    mutate(c)
    expect(catalogSchema.safeParse(c).success).toBe(false)
  }
})
it('preserves original order and visibility while adding optional sections', () => {
  const rows = layoutFor([{ module: 'process' }, { module: 'hero', visible: false }])
  expect(rows.slice(0, 3).map((r) => r.key)).toEqual(['process', 'equipment', 'hero'])
  expect(rows[2].visible).toBe(false)
  expect(rows.find((r) => r.key === 'applications')?.visible).toBe(false)
})
it('keeps immutable history, isolates drafts and accepts an identical retry once', async () => {
  const files = lineFiles()!
  const first = command()
  const receipt = await commitCatalog(files, '1', first)
  expect(await commitCatalog(files, '1', first)).toEqual(receipt)
  expect(await commitCatalog(files, '1', { ...first, publish: false })).toBeNull()
  const prior = await current(files)
  const second = { ...command(), revision: 1, publish: false }
  second.catalog.categories[0].name = 'Draft'
  await commitCatalog(files, '1', second)
  const { state } = await current(lineFiles()!)
  expect(state.previous).toBe(prior.path)
  expect(state.published).toEqual(first.catalog)
  expect(state.draft).toEqual(second.catalog)
  expect(state.receipts).toHaveLength(2)
})
it('prevents lost updates from concurrent editors', async () => {
  const files = lineFiles()!
  const results = await Promise.all(['1', '2'].map((actor) => commitCatalog(files, actor, command())))
  expect(results.filter(Boolean)).toHaveLength(1)
  expect((await current(files)).state.revision).toBe(1)
})
it('never falls back to disk in Vercel Preview', () => {
  vi.stubEnv('VERCEL', '1')
  vi.stubEnv('VERCEL_ENV', 'preview')
  expect(lineFiles()).toBeNull()
})
const request = (body?: unknown, origin = 'https://example.com') =>
  new Request('https://example.com/api/production-lines', {
    method: body ? 'POST' : 'GET',
    headers: { origin, 'test-user': '1' },
    body: JSON.stringify(body),
  })
it('keeps the initial tree visible without a storage binding but rejects all writes', async () => {
  vi.stubEnv('VERCEL', '1')
  vi.stubEnv('VERCEL_ENV', 'production')
  for (const key of ['LINES_LOCAL_DIRECTORY', 'BACKUP_BLOB_STORE_ID', 'BACKUP_BLOB_READ_WRITE_TOKEN'])
    vi.stubEnv(key, '')
  expect((await GET(new Request('https://example.com'))).status).toBe(403)
  const result = await (await GET(request())).json()
  expect(result).toMatchObject({ readOnly: true, draft: { categories: seed, lines: {} }, products: [] })
  expect((await POST(request(command()))).status).toBe(503)
})

it('shows editors only the published tree and refuses their writes', async () => {
  const initial = command()
  expect((await POST(request(initial))).status).toBe(200)
  const draft = { ...command(), revision: 1, publish: false }
  draft.catalog.categories[0].name = 'Private draft'
  expect((await POST(request(draft))).status).toBe(200)
  const read = request()
  const write = request(command())
  for (const req of [read, write]) req.headers.set('test-user', 'editor')
  const result = await (await GET(read)).json()
  expect(result.readOnly).toBe(true)
  expect(result.draft).toEqual({ categories: initial.catalog.categories, lines: {} })
  expect(result.products).toEqual([])
  expect((await POST(write)).status).toBe(403)
})

it('guards editor, origin, image and product types, exposes only published category links by product ID', async () => {
  expect((await GET(new Request('https://example.com'))).status).toBe(403)
  expect((await POST(request(command(), 'https://invalid.example'))).status).toBe(403)
  const initial = await (await GET(request())).json()
  expect(initial.draft.categories).toHaveLength(11)
  expect((await current(lineFiles()!)).state.revision).toBe(0)
  const input = command()
  input.catalog.lines[22] = blankLine()
  expect((await POST(request(input))).status).toBe(400)
  delete input.catalog.lines[22]
  input.catalog.categories[0].image = 999
  expect((await POST(request(input))).status).toBe(400)
  input.catalog.categories[0].image = null
  expect((await POST(request(input))).status).toBe(200)
  expect((await POST(request(command()))).status).toBe(409)
  const html = renderToStaticMarkup(await LineDirectory({ slug: seed[0].slug }))
  expect(html).toMatch(new RegExp('href="/products/renamed/?"'))
  expect(html).toMatch(new RegExp('href="/production-lines/leafy-vegetable-processing-line/?"'))
  expect(html).not.toMatch(new RegExp('href="/products/cutter/?"'))
})
it('renders branching steps, visible equipment and visible videos only', async () => {
  const line = blankLine()
  const image = () => undefined
  const item = { name: 'Wash', image: null, description: 'Clean produce' }
  line.steps = [{ ...item, branches: [{ ...item, name: 'Slices' }] }]
  expect(renderToStaticMarkup(createElement(Workflow, { line, image }))).toMatch(/Wash.*Slices/)
  line.equipment = [true, false].map((visible) => ({
    ...item,
    visible,
    machine: 22,
    model: visible ? 'Shown' : 'Hidden',
  }))
  const html = renderToStaticMarkup(await Equipment({ line, image }))
  expect(html).toMatch(new RegExp('href="/products/cutter/?"'))
  expect(html).not.toContain('Hidden')
  line.videos = [true, false].map((visible) => ({
    visible,
    name: visible ? 'Shown' : 'Hidden',
    image: null,
    url: 'https://youtu.be/12345678901',
  }))
  const texts = { playAria: '', videoError: '', watchOnYouTube: '', contactUs: '', opensNewTab: '' }
  const videos = renderToStaticMarkup(createElement(LineVideos, { line, image, texts }))
  expect(videos).toContain('Shown')
  expect(videos).not.toContain('Hidden')
})

it('publishes categories and individual product settings without leaking sibling drafts', async () => {
  const files = lineFiles()!
  const initial = command()
  initial.catalog.lines[12] = blankLine()
  await commitCatalog(files, '1', { ...initial, scope: 'categories' })
  expect((await current(files)).state.published?.lines).toEqual({})
  initial.catalog.categories[0].name = 'Unpublished'
  await commitCatalog(files, '1', { ...initial, key: randomUUID(), revision: 1, scope: '11' })
  const { state } = await current(files)
  expect(state.published?.lines[11]).toEqual(initial.catalog.lines[11])
  expect(state.published?.categories[0].name).not.toBe('Unpublished')
  expect(state.published?.lines[12]).toBeUndefined()
  expect(state.draft.lines[12]).toBeDefined()
})

it('stores product edits in a separate draft, preserves the tree and publishes only after a current revision', async () => {
  const files = lineFiles()!
  await commitCatalog(files, '1', command())
  const context = {}
  const req = { user: { collection: 'users', role: 'admin', id: 1 } }
  const line = {
    ...blankLine(),
    category: seed[1].id,
    layout: layoutFor(),
    steps: [{ name: 'Wash', description: '', image: null, branches: [] }],
  }
  const stage = async (revision: number, status: string) => {
    const data = { category: 'production-lines', _status: status, lineSettings: { id: '11', line, revision } }
    await stageLine({ data, originalDoc: { id: 11 }, context, req } as unknown as Parameters<typeof stageLine>[0])
    expect(data).not.toHaveProperty('lineSettings')
    await storeLine({ doc: { id: 11, _status: status }, context, req } as unknown as Parameters<typeof storeLine>[0])
  }
  await stage(1, 'draft')
  const state = (await current(files)).state
  expect(state.published?.lines[11].category).toBe(seed[0].id)
  expect(state.draft.lines[11].layout).toEqual(lineLayout(layoutFor()))
  await expect(stage(1, 'published')).rejects.toThrow('已更新')
  await stage(2, 'published')
  const live = (await current(files)).state.published!
  expect(live.lines[11].steps[0].name).toBe('Wash')
  expect(live.lines[11].category).toBe(seed[1].id)
  expect(catalogLinks(activeCategories(live.categories))[1]).toEqual({
    label: seed[1].name,
    depth: 1,
    href: '/production-lines/' + seed[1].slug + '/',
  })
})

it('publishes equipment and materials without publishing unrelated drafts', async () => {
  const files = lineFiles()!
  const first = command()
  first.catalog.lines[11].steps = [{ name: 'Private', image: null, description: '', branches: [] }]
  await commitCatalog(files, '1', { ...first, scope: 'categories' })
  const cards = {
    materials: [{ name: 'Garlic', image: null, description: '' }],
    equipment: [{ name: 'Washer', image: null, description: '', model: 'A', machine: null, visible: true }],
  }
  for (const [revision, status] of [[1, 'draft'], [2, 'published']] as const) {
    const context = {}
    const req = { user: { collection: 'users', role: 'admin', id: 1 } }
    const data = { category: 'production-lines', lineAssignment: { revision, category: seed[0].id, cards } }
    await prepareAssignment({ data, context, req, originalDoc: { id: 11 } } as unknown as Parameters<typeof prepareAssignment>[0])
    await saveAssignment({ doc: { id: 11, _status: status }, context, req } as unknown as Parameters<typeof saveAssignment>[0])
    const { state } = await current(files)
    expect(state.draft.lines[11]).toMatchObject(cards)
    if (status === 'draft') expect(state.published?.lines[11]).toBeUndefined()
    else expect(state.published?.lines[11]).toMatchObject({ ...cards, steps: [] })
  }
})

it('pins legacy membership across draft and publication and returns the navigation override', async () => {
  const files = lineFiles()!
  await commitCatalog(files, '1', command())
  const id = 33
  for (const status of ['draft', 'published']) {
    const context = { ['publishedSlug:products:' + id]: '123' }
    const req = { user: { collection: 'users', role: 'admin', id: 1 }, context }
    const originalDoc = { id, slug: status === 'draft' ? '123' : 'new-name', category: 'production-lines' }
    const data = { slug: 'new-name', _status: status }
    await preserveLegacyGroup({ data, originalDoc, req, context } as unknown as Parameters<typeof preserveLegacyGroup>[0])
    await saveAssignment({ doc: { id, ...data }, req, context } as unknown as Parameters<typeof saveAssignment>[0])
    const { state } = await current(files)
    expect(state.draft.lines[id].category).toBe('garlic-processing-lines')
    expect(state.published?.lines[id]?.category).toBe(status === 'draft' ? undefined : 'garlic-processing-lines')
  }
  const result = await (await GET(request())).json()
  expect(result.titleOverrides['garlic-processing-lines']).toBe('Garlic Systems')
  expect(result.products[0].slug).toBe('renamed')
})
