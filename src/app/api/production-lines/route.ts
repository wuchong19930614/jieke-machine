import { anchor, displaySettings } from '@/lib/listGroups'
import { revalidatePath } from 'next/cache'
import { getPayloadClient } from '@/lib/payload'
import { checkStaff } from '@/lib/staffAuth'
import { productCategory } from '@/lib/productCategories'
import { imageIds, layoutFor } from '@/lib/productionLines'
import { PublicationConflict, command, commitCatalog, current, lineFiles } from '@/lib/server/lineStore'
import seed from '@/lib/server/lineSeed.json'

export const dynamic = 'force-dynamic'
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })

async function handle(request: Request) {
  const payload = await getPayloadClient()
  const write = request.method === 'POST'
  if (write && request.headers.get('origin') !== new URL(payload.config.serverURL).origin)
    return json({ error: '来源不匹配' }, 403)
  const staff = await checkStaff(payload, request.headers, write ? ['admin', 'developer'] : ['admin', 'developer', 'editor'])
  if (!staff.ok) return json({ error: staff.code }, staff.status)
  try {
    const files = lineFiles()
    const initial = { categories: seed, lines: {} }
    if (!files) {
      const reason = process.env.VERCEL && process.env.VERCEL_ENV !== 'production'
        ? '当前为受保护的预览环境'
        : '生产线私有存储不可用，请核对 BACKUP_BLOB_STORE_ID 和 BACKUP_BLOB_READ_WRITE_TOKEN，并确保与媒体库分离'
      if (write) return json({ error: reason }, 503)
      return json({ readOnly: true, warning: reason + '。仅展示初始分类，未读取实际配置。', draft: initial, products: [] })
    }
    if (staff.user.role === 'editor') {
      const { state } = await current(files)
      return json({
        readOnly: true,
        warning: state.published ? '已发布分类，仅管理员和开发协作可修改。' : '尚未发布，仅展示初始分类。',
        draft: { categories: state.published?.categories ?? seed, lines: {} },
        products: [],
      })
    }
    const products = await payload.find({
      collection: 'products',
      pagination: false,
      depth: 0,
      draft: true,
      select: { name: true, slug: true, category: true, sections: true },
    })
    const options = products.docs.map((p) => ({
      id: p.id,
      name: p.name,
      slug: p.slug,
      machine: productCategory(p.category).value === 'standalone-machine',
      layout: layoutFor(p.sections),
    }))
    if (!write) {
      const { state } = await current(files)
      const page = await payload.findGlobal({
        slug: 'products-page', draft: false, depth: 0, select: { listTexts: { productionLinesStyle: true } },
      }).catch(() => null)
      const stored = page?.listTexts?.productionLinesStyle
      return json({
        titleOverrides: Object.fromEntries(state.draft.categories.filter(c => !c.parent)
          .map(c => [c.id, displaySettings(stored, anchor(c.id)).title?.trim() || ''])),
        draft: state.revision ? state.draft : initial,
        publishedIds: state.published?.categories.filter(c => !c.parent && c.enabled).map(c => c.id) ?? [],
        publishedAssignments: Object.fromEntries(Object.entries(state.published?.lines ?? {}).map(([id, line]) => [id, line.category])),
        revision: state.revision,
        latest: state.receipts[0],
        products: options,
      })
    }
    const raw = await request.text()
    if (raw.length > 1000000) return json({ error: '配置过大' }, 413)
    const parsed = command.safeParse(JSON.parse(raw))
    if (!parsed.success) {
      const issue = parsed.error.issues[0]
      return json({ error: issue.path.join('.') + ' ' + issue.message }, 400)
    }
    const { categories, lines } = parsed.data.catalog
    if (parsed.data.scope === 'categories') {
      const { state } = await current(files)
      if (state.revision !== parsed.data.revision) return json({ error: '版本冲突，请刷新核对' }, 409)
      parsed.data.catalog.lines = state.draft.lines
      if (!command.safeParse(parsed.data).success) return json({ error: '分类仍有关联产品' }, 409)
    }
    const refs = categories.map((c) => c.image)
    for (const [id, line] of Object.entries(lines)) {
      if (parsed.data.scope === 'categories') continue
      if (!options.some((p) => !p.machine && p.id === Number(id)))
        return json({ error: '生产线不存在或已改为单机 #' + id }, 400)
      if (line.equipment.some((e) => e.machine && !options.some((p) => p.machine && p.id === e.machine)))
        return json({ error: '设备只能关联现有单机' }, 400)
      refs.push(...imageIds(line))
    }
    const ids = new Set(refs.filter(Boolean))
    const images =
      ids.size &&
      (await payload.count({ collection: 'media', where: { id: { in: [...ids] }, mimeType: { like: 'image/' } } }))
    if (images && images.totalDocs !== ids.size) return json({ error: '请重新选择已失效的图片' }, 400)
    const receipt = await commitCatalog(files, String(staff.user.id), parsed.data)
    if (!receipt) return json({ error: '版本冲突，请先保留本地修改，再刷新核对' }, 409)
    if (receipt.published) {
      revalidatePath('/', 'layout')
      revalidatePath('/products')
      revalidatePath('/products/[slug]', 'page')
      revalidatePath('/site-sitemap.xml')
    }
    return json(receipt)
  } catch (e) {
    if (e instanceof PublicationConflict) return json({ error: e.message }, 409)
    if (e instanceof SyntaxError && write) return json({ error: '配置格式错误' }, 400)
    console.error('Production Lines storage request failed', e instanceof Error ? e.name : 'unknown')
    return json({ error: '读写结果未确认，请重试或核对版本' }, 503)
  }
}
export { handle as GET, handle as POST }
