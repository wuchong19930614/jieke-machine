import { APIError, type Payload } from 'payload'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

import type { BlogState, BlogVersion } from './blogRepository'

const verifiedMappings: Record<string, { id: number; slug: string; code: string }> = {
  P001: { id: 4, slug: 'spicy-bar-production-line', code: '3' },
  P002: { id: 2, slug: '3123', code: '11111' },
  P003: { id: 1, slug: '123', code: '11111' },
  P004: { id: 3, slug: 'food-drying-production-line', code: '3' },
  P005: { id: 5, slug: 'tornado-cutting-machine', code: '1' },
}

export function verifyMarkdownImages(markdown: string) {
  // Validate the rendered AST so inline, reference and escaped syntax share the same rules.
  Markdown({ children: markdown, skipHtml: true, remarkPlugins: [remarkGfm], rehypePlugins: [() => (tree) => {
    const visit = (node: { type: string; tagName?: string; properties?: Record<string, unknown>; children?: unknown[] }) => {
      if (node.type === 'element' && node.tagName === 'img') {
        const { src, alt } = node.properties ?? {}
        if (typeof src !== 'string' || !/^(https:\/\/[^/]|\/(?!\/))/.test(src) ||
          (!(typeof alt === 'string' && alt.trim()) && !src.endsWith('#decorative'))) {
          throw new APIError('INLINE_IMAGE_URL_OR_ALT_REQUIRED', 409)
        }
      }
      for (const child of node.children ?? []) visit(child as Parameters<typeof visit>[0])
    }
    visit(tree)
  }] })
}

export async function validateBlogRelease(payload: Payload, version: BlogVersion, state: BlogState, markdown: string) {
  const { category, primaryProduct, coverImage, productId } = version
  if (!category || !state.categories[category]?.enabled || !primaryProduct || !coverImage ||
      !version.coverAlt?.trim() || !version.author?.trim() || !version.excerpt?.trim() ||
      !version.seoTitle?.trim() || !version.seoDescription?.trim() || !markdown.trim()) {
    throw new APIError('RELEASE_FIELDS_REQUIRED', 409)
  }
  const mapping = verifiedMappings[productId]
  if (!mapping || mapping.id !== primaryProduct || (productId in state.mapping && state.mapping[productId] !== primaryProduct)) {
    throw new APIError('PRODUCT_MAPPING_PENDING_OR_MISMATCH', 409)
  }
  verifyMarkdownImages(markdown)
  const ids = [...new Set([primaryProduct, ...(version.relatedProducts ?? [])])]
  const [products, media] = await Promise.all([
    payload.find({ collection: 'products', draft: false, depth: 0, pagination: false, where: { id: { in: ids }, _status: { equals: 'published' } } }),
    payload.findByID({ collection: 'media', id: coverImage, depth: 0, disableErrors: true }),
  ])
  const primary = products.docs.find((item) => item.id === primaryProduct)
  if (products.docs.length !== ids.length || primary?.slug !== mapping.slug || primary?.productCode !== mapping.code) {
    throw new APIError('PRODUCT_MAPPING_PENDING_OR_MISMATCH', 409)
  }
  if (!media?.url || !media.mimeType?.startsWith('image/')) throw new APIError('COVER_IMAGE_NOT_FOUND', 409)
}
