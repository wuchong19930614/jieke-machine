import { randomUUID } from 'node:crypto'
import { expect, it, vi } from 'vitest'
import { get, put } from '@vercel/blob'
import { command, commitCatalog, current, lineFiles } from '@/lib/server/lineStore'
import seed from '@/lib/server/lineSeed.json'

vi.mock('@vercel/blob', () => ({ get: vi.fn(), put: vi.fn() }))

const binding = (id: string) => ['vercel', 'blob', 'rw', id, randomUUID()].join('_')
const shared = {
  VERCEL: '1', VERCEL_ENV: 'production',
  BACKUP_BLOB_STORE_ID: 'store_backup', BACKUP_BLOB_READ_WRITE_TOKEN: binding('backup'),
  BLOB_STORE_ID: 'store_media', BLOB_READ_WRITE_TOKEN: binding('media'),
}

it.each(['backup', 'store_backup'])('uses the private backup binding for %s', async store => {
  vi.mocked(get).mockResolvedValueOnce(null)
  await current(lineFiles({ ...shared, BACKUP_BLOB_STORE_ID: store })!)
  expect(get).toHaveBeenLastCalledWith('production-lines/v1/current.json', {
    access: 'private', useCache: false, token: shared.BACKUP_BLOB_READ_WRITE_TOKEN,
  })
})

it('rejects missing credentials, preview, local use and either media identifier', () => {
  expect(lineFiles({ ...shared, VERCEL_ENV: 'preview' })).toBeNull()
  expect(lineFiles({ ...shared, VERCEL: '' })).toBeNull()
  expect(lineFiles({ ...shared, BACKUP_BLOB_STORE_ID: '' })).toBeNull()
  expect(lineFiles({ ...shared, BACKUP_BLOB_READ_WRITE_TOKEN: ' ' })).toBeNull()
  expect(lineFiles({ ...shared, BLOB_STORE_ID: 'store_BACKUP' })).toBeNull()
  expect(lineFiles({ ...shared, BLOB_READ_WRITE_TOKEN: binding('backup') })).toBeNull()
})

it('stops before any I/O on a store mismatch', () => {
  vi.clearAllMocks()
  expect(() => lineFiles({ ...shared, BACKUP_BLOB_STORE_ID: 'wrong' })).toThrow('MISMATCH')
  expect(get).not.toHaveBeenCalled()
  expect(put).not.toHaveBeenCalled()
})

it('never retries another store on errors', async () => {
  vi.mocked(get).mockClear().mockRejectedValueOnce(new Error('offline'))
  await expect(current(lineFiles(shared)!)).rejects.toThrow('offline')
  expect(get).toHaveBeenCalledTimes(1)
})

it('reloads added, edited and deleted categories via the shared private Blob adapter', async () => {
  const files = new Map<string, { text: string; etag: string }>()
  const paths = /^production-lines\/v1\/(current\.json|versions\/[a-f0-9-]+\.json)$/
  vi.mocked(get).mockImplementation(async path => {
    expect(path).toMatch(paths)
    const file = files.get(String(path))
    return file ? { statusCode: 200, stream: new Response(file.text).body, blob: { etag: file.etag } } as Awaited<ReturnType<typeof get>> : null
  })
  vi.mocked(put).mockImplementation(async (path, body, options) => {
    expect(path).toMatch(paths)
    expect(options).toMatchObject({ access: 'private', token: shared.BACKUP_BLOB_READ_WRITE_TOKEN,
      allowOverwrite: files.has(path), ifMatch: files.get(path)?.etag })
    files.set(path, { text: String(body), etag: randomUUID() })
    return {} as Awaited<ReturnType<typeof put>>
  })
  const connect = () => lineFiles(shared)!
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
