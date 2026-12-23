import { randomUUID } from 'node:crypto'
import { APIError, type CollectionBeforeChangeHook, type CollectionBeforeValidateHook, type CollectionAfterChangeHook } from 'payload'
import { z } from 'zod'
import { hasRole } from '@/access'
import { legacyGroupSlug, rootFor } from '@/lib/listGroups'
import { blankLine, extension } from '@/lib/productionLines'
import { current, lineFiles, commitCatalog, PublicationConflict } from '@/lib/server/lineStore'

const selection = z.object({
  revision: z.number().int(),
  category: z.string().min(1).nullable(),
  cards: extension.pick({ materials: true, equipment: true }).optional(),
})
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
  if (!result.success) return fail('请检查产品归属、物料与设备的英文名称及图片')
  const { category, revision } = result.data
  const machine = (data.category ?? originalDoc?.category) === 'standalone-machine'
  if (machine) delete result.data.cards
  if (!machine && !category && !result.data.cards) return data
  if (machine && category !== null) return fail('产品类型和归属不一致，请重新选择')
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
  const cards = result.data.cards
  const matches = (line = blankLine()) => !cards ||
    (JSON.stringify(cards.materials) === JSON.stringify(line.materials) &&
     JSON.stringify(cards.equipment) === JSON.stringify(line.equipment))
  if (!machine && !category && state.draft.lines[id]?.category) return fail('请选择生产线大类')
  if (cards && (!matches(state.draft.lines[id]) || !matches(state.published?.lines[id]))) {
    const images = [...new Set([...cards.materials, ...cards.equipment].map(c => c.image).filter(Boolean))]
    const machines = [...new Set(cards.equipment.map(c => c.machine).filter(Boolean))]
    if (images.length && (await req.payload.count({ req, collection: 'media',
      where: { id: { in: images }, mimeType: { like: 'image/' } } })).totalDocs !== images.length)
      return fail('物料或设备图片已失效')
    if (machines.length && (await req.payload.count({ req, collection: 'products',
      where: { id: { in: machines }, category: { equals: 'standalone-machine' } } })).totalDocs !== machines.length)
      return fail('关联设备必须为单机')
  } else delete result.data.cards
  if (
    !result.data.cards &&
    (state.draft.lines[id]?.category ?? null) === category &&
    (state.published?.lines[id]?.category ?? null) === category
  )
    return data
  context[key] = result.data
  return data
}

// A slug-only edit may come from the API without the admin assignment field.
// Pin the old public group by product ID before losing the legacy lookup key.
export const preserveLegacyGroup: CollectionBeforeChangeHook = async ({ data, originalDoc, req, context }) => {
  const id = originalDoc?.id
  const pending = context[key] as Pending | undefined
  if (!id || pending?.category || (data.category ?? originalDoc.category) === 'standalone-machine') return data
  const old = (data._status === 'published' && req.context['publishedSlug:products:' + id]) || originalDoc.slug
  if (!legacyGroupSlug(old) || old === (data.slug ?? originalDoc.slug)) return data
  const { state } = await current(lineFiles() ?? fail('修改旧生产线网址前请先恢复分类存储'))
  if (state.published?.lines[id]?.category) return data
  const root = rootFor({ id, slug: old }, state.published)
  if (!root?.enabled) return data
  if (!hasRole(req, 'admin', 'developer')) throw new APIError('请管理员先确认旧生产线归属再修改网址', 403)
  const draftId = state.draft.lines[id]?.category
  if ((draftId && draftId !== root.id) || !state.draft.categories.some(c => c.id === root.id && c.enabled && !c.parent))
    return fail('请先核对草稿与已发布的生产线归属')
  context[key] = { revision: state.revision, ...pending, category: root.id }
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
  const line = { ...(draft.lines[id] ?? blankLine()), category: pending.category, ...pending.cards }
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
      { assignmentOnly: true, includeCards: !!pending.cards },
    )
    if (!receipt) return fail('分类版本冲突，请刷新核对产品归属')
  } catch (e) {
    if (e instanceof APIError) throw e
    return fail(e instanceof PublicationConflict ? e.message : '产品归属保存结果未确认，请刷新核对')
  }
  return doc
}
