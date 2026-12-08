import { describe, expect, it } from 'vitest'
import { getBlogPlan, normalizeBlogSlug, snapshotBlogVersion } from '../src/lib/blogEditorial'

describe('blog editorial rules', () => {
  it('preserves all 45 planned IDs and the three mandatory review flags', () => {
    const ids = Array.from({ length: 45 }, (_, i) => 'ART' + String(i + 1).padStart(3, '0'))
    const planned = ids.map(getBlogPlan)
    expect(planned.map((entry) => entry?.articleId)).toEqual(ids)
    expect(planned.filter((entry) => entry?.pendingTopicReview).map((entry) => entry?.articleId))
      .toEqual(['ART019', 'ART020', 'ART021'])
    expect(planned[20]).toMatchObject({ productId: 'P003', targetPageId: 'CAT003' })
    expect(planned[21]).toMatchObject({ productId: 'P004', targetPageId: 'CAT004' })
    expect(planned[44]).toMatchObject({ productId: 'P007', targetPageId: 'CAT007' })
    expect(['ART000', 'ART046', 'ART1'].map(getBlogPlan)).toEqual([null, null, null])
  })

  it('normalizes URLs and rejects reserved, empty and multi-segment slugs', () => {
    expect(normalizeBlogSlug(' Garlic-Line ')).toBe('garlic-line')
    expect([' CATEGORY ', ' ', 'two/parts', 'two--parts'].map(normalizeBlogSlug))
      .toEqual([null, null, null, null])
  })

  it('normalizes relationship IDs and object key order without erasing content or relation order', () => {
    const fields = {
      title: 'Garlic Line', slug: 'garlic-line', productId: 'P003', targetPageId: 'CAT003',
      coverAlt: 'Garlic line', category: { id: 3 }, relatedProducts: [6, 7],
      content: { root: { version: 1, type: 'root' } },
    }
    const original = snapshotBlogVersion(fields)
    expect(snapshotBlogVersion({ ...fields, category: '3', content: { root: { type: 'root', version: 1 } } }))
      .toEqual(original)
    for (const change of [{ seoTitle: 'Different SEO' }, { coverAlt: '' }, { relatedProducts: [7, 6] }, { slug: 'revised' }]) {
      expect(snapshotBlogVersion({ ...fields, ...change }).contentHash).not.toBe(original.contentHash)
    }
  })
})
