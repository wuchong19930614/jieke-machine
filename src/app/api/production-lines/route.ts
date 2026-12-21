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
  const staff = await checkStaff(payload, request.headers, ['admin', 'developer'])
  if (!staff.ok) return json({ error: staff.code }, staff.status)
  try {
    const files = lineFiles()
    if (!files) return json({ error: '未配置独立存储，或当前为受保护预览环境' }, 503)
    const products = await payload.find({
      collection: 'products',
      pagination: false,
      depth: 0,
      draft: true,
      select: { name: true, category: true, sections: true },
    })
    const options = products.docs.map((p) => ({
      id: p.id,
      name: p.name,
      machine: productCategory(p.category).value === 'standalone-machine',
      layout: layoutFor(p.sections),
    }))
    if (!write) {
      const { state } = await current(files)
      return json({
        draft: state.revision ? state.draft : { categories: seed, lines: {} },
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
    const refs = categories.map((c) => c.image)
    for (const [id, line] of Object.entries(lines)) {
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
      revalidatePath('/production-lines', 'layout')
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
