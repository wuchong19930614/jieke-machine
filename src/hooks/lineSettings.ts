import { randomUUID } from 'node:crypto'
import { APIError, type CollectionBeforeChangeHook, type CollectionAfterChangeHook } from 'payload'
import { z } from 'zod'
import { PRODUCT_SECTION_DEFAULT_BACKGROUND, type ProductSectionKey } from '@/lib/constants'
import seed from '@/lib/server/lineSeed.json'
import { hasRole } from '@/access'
import { catalogSchema, extension, imageIds, lineLayout } from '@/lib/productionLines'
import { productCategory } from '@/lib/productCategories'
import { commitCatalog, current, lineFiles, PublicationConflict } from '@/lib/server/lineStore'

const input = z.object({ id: z.string(), revision: z.number().int(), line: extension })
const fail = (message: string): never => {
  throw new APIError(message, 409, undefined, true)
}

// The UI sends only this product's transient input. Never store it in a Product or its versions.
export const stageLine: CollectionBeforeChangeHook = async ({ data, originalDoc, req, context }) => {
  const raw = data.lineSettings
  delete data.lineSettings
  if (!raw || productCategory(data.category ?? originalDoc?.category).value !== 'production-lines') return data
  if (!hasRole(req, 'admin', 'developer')) throw new APIError('无权修改生产线设置', 403)
  const result = input.safeParse(raw)
  if (!result.success)
    return fail('请检查生产线名称、工艺、设备及视频链接：' + result.error.issues[0].path.join('.'))
  const { id, line, revision } = result.data
  if (id !== String(originalDoc?.id)) return fail('产品编号不一致，请刷新')
  const files = lineFiles() ?? fail('未配置生产线存储')
  const { state } = await current(files)
  if (revision !== state.revision) return fail('生产线配置已更新，请刷新后核对')
  if (line.layout) line.layout = lineLayout(line.layout)
  // Legacy records can have no native sections. Seed their existing array on first save only.
  if (!data.sections?.length && !originalDoc?.sections?.length && line.layout) {
    data.sections = line.layout
      .filter((row) => row.key !== 'materials' && row.key !== 'equipment')
      .map((row) => ({
        module: row.key,
        visible: row.visible,
        background: PRODUCT_SECTION_DEFAULT_BACKGROUND[row.key as ProductSectionKey],
      }))
  }
  const catalog = catalogSchema.safeParse({
    categories: state.revision ? state.draft.categories : seed,
    lines: { ...state.draft.lines, [id]: line },
  })
  if (!catalog.success) return fail('分类或模块无效，请先保存分类')
  if (
    data._status === 'published' &&
    line.category &&
    !state.published?.categories.some((c) => c.id === line.category)
  )
    return fail('请先发布所属分类')
  const ids = [...new Set(imageIds(line).filter(Boolean))]
  const machines = [...new Set(line.equipment.map((e) => e.machine).filter(Boolean))]
  if (
    ids.length &&
    (
      await req.payload.count({
        req,
        collection: 'media',
        where: { id: { in: ids }, mimeType: { like: 'image/' } },
      })
    ).totalDocs !== ids.length
  )
    return fail('生产线图片已失效')
  if (
    machines.length &&
    (
      await req.payload.count({
        req,
        collection: 'products',
        where: { id: { in: machines }, category: { equals: 'standalone-machine' } },
      })
    ).totalDocs !== machines.length
  )
    return fail('关联设备必须为单机')
  context['line:' + id] = { catalog: catalog.data, revision, scope: id, key: randomUUID() }
  return data
}

export const storeLine: CollectionAfterChangeHook = async ({ doc, req, context }) => {
  const key = 'line:' + doc.id
  const staged = context[key] as Omit<Parameters<typeof commitCatalog>[2], 'publish'> | undefined
  if (!staged) return doc
  delete context[key]
  try {
    const receipt = await commitCatalog(lineFiles() ?? fail('未配置生产线存储'), String(req.user?.id), {
      ...staged,
      publish: doc._status === 'published',
    })
    if (!receipt) return fail('生产线配置发生并发冲突，请刷新后核对')
  } catch (e) {
    if (e instanceof APIError) throw e
    return fail(e instanceof PublicationConflict ? e.message : '生产线保存结果未确认，请重新打开核对后再试')
  }
  return doc
}
