import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import { blankLine, catalogSchema, type Catalog } from '../productionLines'
import { digest, localBlogFiles, privateBlogFiles, type BlogFiles } from './blogFiles'

export const prefix = 'production-lines/v1/'
export function lineFiles(env: Record<string, string | undefined> = process.env) {
  if (env.VERCEL && env.VERCEL_ENV !== 'production') return null
  if (!env.VERCEL && env.LINES_LOCAL_DIRECTORY) return localBlogFiles(join(env.LINES_LOCAL_DIRECTORY, prefix))
  if (env.VERCEL && env.LINES_LOCAL_DIRECTORY) throw Error('Local storage not allowed')
  if (!env.VERCEL) return null

  // Match the SDK's optional store_ prefix before checking both media identifiers.
  const store = env.BACKUP_BLOB_STORE_ID?.trim().replace(/^store_/, '')
  const token = env.BACKUP_BLOB_READ_WRITE_TOKEN?.trim()
  if (!store || !token) return null
  const mediaId = env.BLOB_STORE_ID?.trim().replace(/^store_/, '')
  const mediaTokenId = /^vercel_blob_rw_([a-z0-9]+)_/i.exec(env.BLOB_READ_WRITE_TOKEN?.trim() ?? '')?.[1]
  if ([mediaId, mediaTokenId].some(id => id?.toLowerCase() === store.toLowerCase())) return null

  // The adapter validates the token's store ID before any private Blob request.
  return privateBlogFiles(token, store, prefix)
}

export class PublicationConflict extends Error {}

export const command = z.object({
  key: z.uuid(),
  revision: z.number().int().nonnegative(),
  publish: z.boolean(),
  scope: z
    .string()
    .regex(/^(categories|[1-9]\d*)$/)
    .optional(),
  catalog: catalogSchema,
})
type Receipt = { actor: string; key: string; hash: string; time: string; published: boolean; revision: number }
type State = {
  revision: number
  draft: Catalog
  published: Catalog | null
  receipts: Receipt[]
  previous: string | null
}
export async function current(files: BlogFiles) {
  const head = await files.read('current.json')
  let state: State = {
    revision: 0,
    draft: { categories: [], lines: {} },
    published: null,
    receipts: [],
    previous: null,
  }
  if (!head) return { state, etag: null, path: null }
  const { path, hash } = JSON.parse(head.text)
  if (!/^versions\/[a-f0-9-]+\.json$/.test(path)) throw Error('Invalid version')
  const version = await files.read(path)
  if (!version || digest(version.text) !== hash) throw Error('Invalid snapshot')
  state = JSON.parse(version.text)
  catalogSchema.parse(state.draft)
  if (state.published) catalogSchema.parse(state.published)
  return { state, etag: head.etag, path: path as string }
}
export async function commitCatalog(files: BlogFiles, actor: string, input: z.infer<typeof command>, options?: { assignmentOnly: true; includeCards?: boolean }) {
  const { state, etag, path } = await current(files)
  const hash = digest(JSON.stringify(input))
  const receipt = state.receipts.find((r) => r.actor === actor && r.key === input.key)
  if (receipt) return receipt.hash === hash ? receipt : null
  if (state.revision !== input.revision) return null
  const revision = state.revision + 1
  const result = {
    actor,
    key: input.key,
    hash,
    time: new Date().toISOString(),
    published: input.publish,
    revision,
  }
  let published = state.published
  if (input.publish) {
    if (!input.scope) published = input.catalog
    else if (input.scope === 'categories') {
      const lines = Object.fromEntries(
        Object.entries(published?.lines ?? {}).filter(([id]) => input.catalog.lines[id]),
      )
      published = { categories: input.catalog.categories, lines }
    } else {
      const line = input.catalog.lines[input.scope]
      if (!line) throw new PublicationConflict('请先设置当前生产线')
      const nextLine = options?.assignmentOnly
        ? { ...(published?.lines[input.scope] ?? blankLine()), category: line.category,
            ...(options.includeCards ? { materials: line.materials, equipment: line.equipment } : {}) }
        : line
      published = { categories: published?.categories ?? [], lines: { ...published?.lines, [input.scope]: nextLine } }
    }
    if (!catalogSchema.safeParse(published).success)
      throw new PublicationConflict(
        input.scope === 'categories' ? '请先更改并发布仍在使用该分类的产品。' : '请先在产品管理列表发布所属分类。',
      )
  }
  const next: State = {
    revision,
    previous: path,
    draft: input.catalog,
    published,
    receipts: [result, ...state.receipts.slice(0, 99)],
  }
  const text = JSON.stringify(next)
  const target = 'versions/' + randomUUID() + '.json'
  if (!(await files.write(target, text, null))) throw Error('Version conflict')
  try {
    if (await files.write('current.json', JSON.stringify({ path: target, hash: digest(text) }), etag))
      return result
  } catch (error) {
    const latest = await current(files)
    if (!latest.state.receipts.some((r) => r.actor === actor && r.hash === hash)) throw error
    return result
  }
  return (await current(files)).state.receipts.find((r) => r.actor === actor && r.hash === hash) ?? null
}
