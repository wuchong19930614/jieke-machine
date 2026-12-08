import { createLocalReq, type Payload } from 'payload'

// Verified source: docs/seo/Product_Page_CMS_Mapping.md, 2026-12-07.
const mappings = [
  { planningProduct: 'P001', id: 4, slug: 'spicy-bar-production-line', code: '3' },
  { planningProduct: 'P002', id: 2, slug: '3123', code: '11111' },
  { planningProduct: 'P003', id: 1, slug: '123', code: '11111' },
  { planningProduct: 'P004', id: 3, slug: 'food-drying-production-line', code: '3' },
  { planningProduct: 'P005', id: 5, slug: 'tornado-cutting-machine', code: '1' },
  { planningProduct: 'P006' },
  { planningProduct: 'P007' },
] as const

export async function initializeBlogMappings(payload: Payload, verifier: number) {
  const user = await payload.findByID({ collection: 'users', id: verifier, depth: 0 })
  if (user.role !== 'admin') throw new Error('Use the ID of the administrator responsible for confirming the mapping')
  const req = await createLocalReq({ user }, payload)
  const report = { verified: [] as string[], pending: [] as string[], skipped: [] as string[] }
  for (const mapping of mappings) {
    const { planningProduct } = mapping
    const existing = await payload.count({ collection: 'product-page-cms-mapping', where: { planningProduct: { equals: planningProduct } } })
    if (existing.totalDocs) {
      report.skipped.push(planningProduct)
      continue
    }
    const product = 'id' in mapping ? (await payload.find({
      collection: 'products', draft: false, depth: 0, limit: 1,
      where: { id: { equals: mapping.id }, slug: { equals: mapping.slug }, productCode: { equals: mapping.code }, _status: { equals: 'published' } },
    })).docs[0] : undefined
    const status = product ? 'verified' : 'pending'
    await payload.create({
      collection: 'product-page-cms-mapping', req,
      data: { planningProduct, status, product: product?.id, pageId: 'PROD' + planningProduct.slice(1), productName: planningProduct },
    })
    report[status].push(planningProduct)
  }
  return report
}
