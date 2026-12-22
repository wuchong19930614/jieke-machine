import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { command, commitCatalog, current, lineFiles } from '@/lib/server/lineStore'
import seed from '@/lib/server/lineSeed.json'

vi.mock('@vercel/blob', () => ({ get: vi.fn(), put: vi.fn() }))

const binding = (id: string) => ['vercel', 'blob', 'rw', id, randomUUID()].join('_')
const shared = {
  VERCEL: '1', VERCEL_ENV: 'production',
  BLOG_BLOB_STORE_ID: 'shared', BLOG_BLOB_READ_WRITE_TOKEN: binding('shared'),
}
const dedicated = { LINES_BLOB_STORE_ID: 'lines', LINES_BLOB_READ_WRITE_TOKEN: binding('lines') }

it.each([{}, { LINES_BLOB_STORE_ID: 'lines' }, { LINES_BLOB_READ_WRITE_TOKEN: binding('lines') },
  { ...dedicated, LINES_BLOB_READ_WRITE_TOKEN: ' ' }, dedicated])('selects a complete private binding', async partial => {
  vi.mocked(get).mockResolvedValueOnce(null)
  await current(lineFiles({ ...shared, ...partial })!)
  expect(get).toHaveBeenLastCalledWith('production-lines/v1/current.json', {
    access: 'private', useCache: false,
    token: partial === dedicated ? dedicated.LINES_BLOB_READ_WRITE_TOKEN : shared.BLOG_BLOB_READ_WRITE_TOKEN,
  })
})

it('keeps closed when unsafe and never retries another store on errors', async () => {
  expect(lineFiles({ ...shared, VERCEL_ENV: 'preview' })).toBeNull()
  expect(lineFiles({ ...shared, VERCEL: '' })).toBeNull()
  expect(lineFiles({ ...shared, BLOB_READ_WRITE_TOKEN: shared.BLOG_BLOB_READ_WRITE_TOKEN })).toBeNull()
  expect(lineFiles({ ...shared, BLOG_BLOB_STORE_ID: '', LINES_BLOB_STORE_ID: 'shared' })).toBeNull()
  expect(() => lineFiles({ ...shared, ...dedicated, LINES_BLOB_STORE_ID: 'wrong' })).toThrow('MISMATCH')
  vi.mocked(get).mockClear().mockRejectedValueOnce(new Error('offline'))
  await expect(current(lineFiles({ ...shared, ...dedicated })!)).rejects.toThrow('offline')
  expect(get).toHaveBeenCalledTimes(1)
})

it('reloads added, edited and deleted categories via the shared private Blob adapter', async () => {
  const files = new Map<string, { text: string; etag: string }>()
  vi.mocked(get).mockImplementation(async path => {
    const file = files.get(String(path))
    return file ? { statusCode: 200, stream: new Response(file.text).body, blob: { etag: file.etag } } as Awaited<ReturnType<typeof get>> : null
  })
  vi.mocked(put).mockImplementation(async (path, body, options) => {
    expect(path.startsWith('production-lines/v1/')).toBe(true)
    expect(options).toMatchObject({ access: 'private', token: shared.BLOG_BLOB_READ_WRITE_TOKEN,
      allowOverwrite: files.has(path), ifMatch: files.get(path)?.etag })
    files.set(path, { text: String(body), etag: randomUUID() })
    return {} as Awaited<ReturnType<typeof put>>
  })
  const connect = () => lineFiles({ ...shared, LINES_BLOB_STORE_ID: 'lines' })!
  const added = { ...seed[0], id: 'extra', slug: 'extra', name: 'Extra' }
  const changes = [[...seed, added], [...seed, { ...added, name: 'Edited' }], seed]
  for (const [revision, categories] of changes.entries()) {
    const input = command.parse({ revision, publish: true, key: randomUUID(), scope: 'categories', catalog: { categories, lines: {} } })
    expect(await commitCatalog(connect(), '1', input)).toMatchObject({ revision: revision + 1 })
    const { state } = await current(connect())
    expect(state.draft.categories).toEqual(input.catalog.categories)
    expect(state.published?.categories).toEqual(input.catalog.categories)
  }
})
