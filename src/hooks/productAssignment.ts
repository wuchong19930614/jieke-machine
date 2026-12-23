import { randomUUID } from 'node:crypto'
import { APIError, type CollectionBeforeValidateHook, type CollectionAfterChangeHook } from 'payload'
import { z } from 'zod'
import { hasRole } from '@/access'
import { blankLine } from '@/lib/productionLines'
import { current, lineFiles, commitCatalog, PublicationConflict } from '@/lib/server/lineStore'

const selection = z.object({ revision: z.number().int(), category: z.string().min(1).nullable() })
const fail = (why: string): never => {
  throw new APIError(why, 409, undefined, true)
}
type Pending = z.infer<typeof selection>
const key = 'productLineAssignment'

export const prepareAssignment: CollectionBeforeValidateHook = async ({ data, req, context, originalDoc }) => {
  if (!data?.lineAssignment) return data
  const raw = data.lineAssignment
  delete data.lineAssignment
  if (!hasRole(req, 'admin', 'developer')) throw new APIError('无权修改生产线归属', 403)
  const result = selection.safeParse(raw)
  if (!result.success) return fail('请重新选择产品归属')
  const { category, revision } = result.data
  const machine = (data.category ?? originalDoc?.category) === 'standalone-machine'
  if (!machine && !category) return data
  if (machine !== (category === null)) return fail('产品类型和归属不一致，请重新选择')
  const { state } = await current(lineFiles() ?? fail('生产线存储不可用'))
  if (revision !== state.revision) return fail('分类版本已更新，请刷新后核对')
  if (
    category &&
    category !== state.draft.lines[originalDoc?.id]?.category &&
    ![state.draft, state.published].every((c) =>
      c?.categories.some((row) => row.id === category && row.enabled && !row.parent),
    )
  )
    return fail('请先发布并启用所属生产线大类')
  const id = originalDoc?.id
  if (
    (state.draft.lines[id]?.category ?? null) === category &&
    (state.published?.lines[id]?.category ?? null) === category
  )
    return data
  context[key] = result.data
  return data
}

export const saveAssignment: CollectionAfterChangeHook = async ({ doc, context, req }) => {
  const pending = context[key] as Pending | undefined
  if (!pending) return doc
  delete context[key]
  const files = lineFiles() ?? fail('生产线存储不可用')
  const { state } = await current(files)
  if (pending.revision !== state.revision) return fail('分类版本冲突，请刷新核对产品归属')
  const id = String(doc.id)
  const draft = state.draft
  const line = { ...(draft.lines[id] ?? blankLine()), category: pending.category }
  // Publishing a product assignment must never publish unrelated draft extensions.
  try {
    const receipt = await commitCatalog(
      files,
      String(req.user?.id),
      {
        revision: pending.revision,
        key: randomUUID(),
        publish: doc._status === 'published',
        scope: id,
        catalog: { ...draft, lines: { ...draft.lines, [id]: line } },
      },
      { assignmentOnly: true },
    )
    if (!receipt) return fail('分类版本冲突，请刷新核对产品归属')
  } catch (e) {
    if (e instanceof APIError) throw e
    return fail(e instanceof PublicationConflict ? e.message : '产品归属保存结果未确认，请刷新核对')
  }
  return doc
}
