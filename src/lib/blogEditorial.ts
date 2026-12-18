import type { ArticleText, BlogTypography } from './blogTypography'
import { createHash } from 'node:crypto'

const plannedProducts = [
  { productId: 'P001', targetPageId: 'CAT001', lastArticle: 8 },
  { productId: 'P002', targetPageId: 'CAT002', lastArticle: 14 },
  { productId: 'P003', targetPageId: 'CAT003', lastArticle: 21 },
  { productId: 'P004', targetPageId: 'CAT004', lastArticle: 28 },
  { productId: 'P005', targetPageId: 'CAT005', lastArticle: 34 },
  { productId: 'P006', targetPageId: 'CAT006', lastArticle: 39 },
  { productId: 'P007', targetPageId: 'CAT007', lastArticle: 45 },
] as const

export function getBlogPlan(articleId: string) {
  if (!/^ART[0-9]{3}$/.test(articleId)) return null
  const articleNumber = Number(articleId.slice(3))
  if (articleNumber === 0) return null

  const product = plannedProducts.find(({ lastArticle }) => articleNumber <= lastArticle)
  if (!product) return null

  return {
    articleId,
    productId: product.productId,
    targetPageId: product.targetPageId,
    pendingTopicReview: articleNumber >= 19 && articleNumber <= 21,
  }
}

export function normalizeBlogSlug(value: string): string | null {
  const slug = value.trim().toLowerCase()
  return slug !== 'category' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null
}

type RecordID = number | string
type Relationship = RecordID | { id: RecordID } | null | undefined

type EditorialFields = {
  typography?: BlogTypography<ArticleText>
  title: string
  slug: string
  excerpt?: string | null
  content?: unknown
  author?: string | null
  coverImage?: Relationship
  coverAlt?: string | null
  category?: Relationship
  primaryProduct?: Relationship
  productId: string
  targetPageId: string
  relatedProducts?: Relationship[] | null
  relatedArticles?: Relationship[] | null
  seoTitle?: string | null
  seoDescription?: string | null
  focusKeyword?: string | null
  supportingKeywords?: unknown
  noindex?: boolean | null
}

function relationshipID(value: Relationship): string | null {
  const id = typeof value === 'object' ? value?.id : value
  return id == null ? null : String(id)
}

function sortObjectKeys(_key: string, value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : Number(a > b))))
}

export function snapshotBlogVersion(fields: EditorialFields) {
  const content = {
    ...(fields.typography && Object.keys(fields.typography).length ? { typography: fields.typography } : {}),
    title: fields.title,
    slug: fields.slug,
    excerpt: fields.excerpt ?? null,
    content: fields.content ?? null,
    author: fields.author ?? null,
    coverImage: relationshipID(fields.coverImage),
    coverAlt: fields.coverAlt ?? null,
    category: relationshipID(fields.category),
    productId: fields.productId,
    targetPageId: fields.targetPageId,
    primaryProduct: relationshipID(fields.primaryProduct),
    relatedProducts: (fields.relatedProducts ?? []).map(relationshipID),
    relatedArticles: (fields.relatedArticles ?? []).map(relationshipID),
    seoTitle: fields.seoTitle ?? null,
    seoDescription: fields.seoDescription ?? null,
    focusKeyword: fields.focusKeyword ?? null,
    supportingKeywords: fields.supportingKeywords ?? null,
    noindex: fields.noindex ?? false,
  }
  const snapshot = JSON.stringify(content, sortObjectKeys)
  return { snapshot, contentHash: createHash('sha256').update(snapshot).digest('hex') }
}
