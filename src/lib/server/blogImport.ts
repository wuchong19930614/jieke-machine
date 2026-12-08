import type { Payload } from 'payload'

import { getBlogPlan } from '@/lib/blogEditorial'

export type PlannedArticle = {
  articleId: string
  productId: string
  targetPageId: string
  title: string
  focusKeyword: string
  supportingKeywords: string[]
}

export async function importBlogDrafts(payload: Payload, entries: PlannedArticle[]) {
  const report = { created: [] as string[], skipped: [] as string[], conflicts: [] as string[], failed: [] as string[] }
  const entriesByID = new Map<string, PlannedArticle>()
  const conflictingIDs = new Set<string>()
  for (const entry of entries) {
    const plan = getBlogPlan(entry.articleId)
    const previous = entriesByID.get(entry.articleId)
    if (!plan || plan.productId !== entry.productId || plan.targetPageId !== entry.targetPageId || !entry.title.trim() ||
        (previous && JSON.stringify(previous) !== JSON.stringify(entry))) conflictingIDs.add(entry.articleId)
    entriesByID.set(entry.articleId, entry)
  }

  const readExisting = async (articleId: string) => (await payload.find({
    collection: 'blog-posts', draft: true, depth: 0, limit: 1, where: { articleId: { equals: articleId } },
  })).docs[0]
  const recordExisting = (entry: PlannedArticle, existing: NonNullable<Awaited<ReturnType<typeof readExisting>>>) => {
    const consistent = existing.productId === entry.productId && existing.targetPageId === entry.targetPageId
    report[consistent ? 'skipped' : 'conflicts'].push(entry.articleId)
  }
  for (const entry of entriesByID.values()) {
    if (conflictingIDs.has(entry.articleId)) {
      report.conflicts.push(entry.articleId)
      continue
    }
    try {
      const existing = await readExisting(entry.articleId)
      if (existing) {
        recordExisting(entry, existing)
        continue
      }
      const { docs: [mapping] } = await payload.find({
        collection: 'product-page-cms-mapping', depth: 1, limit: 1,
        where: { planningProduct: { equals: entry.productId }, status: { equals: 'verified' } },
      })
      const product = typeof mapping?.product === 'object' ? mapping.product : null
      const primaryProduct = product?._status === 'published' && product.slug ? product.id : undefined
      await payload.create({
        collection: 'blog-posts', draft: true, depth: 0,
        data: { ...entry, slug: entry.articleId.toLowerCase(), primaryProduct },
      })
      report.created.push(entry.articleId)
    } catch (error) {
      // An overlapping import may have won the unique Article ID constraint.
      const existing = await readExisting(entry.articleId)
      if (existing) recordExisting(entry, existing)
      else {
        report.failed.push(entry.articleId)
        payload.logger.warn({ err: error, articleId: entry.articleId, msg: 'Article plan import failed' })
      }
    }
  }
  return report
}
