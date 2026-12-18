import type { ArticleText, BlogTypography, CategoryText } from '@/lib/blogTypography'
import { randomUUID } from 'node:crypto'
import { APIError } from 'payload'


import { configuredBlogFiles, digest, type BlogFiles } from './blogFiles'

export type BlogCategory = {
  typography?: BlogTypography<CategoryText>
  id: number; name: string; slug: string; description: string; enabled: boolean; allowIndexing: boolean
  sortOrder: number; seoTitle?: string; seoDescription?: string; createdAt: string; updatedAt: string
}

export type BlogFields = {
  typography?: BlogTypography<ArticleText>
  articleId: string; title: string; slug: string; productId: string; targetPageId: string
  excerpt?: string; author?: string; coverImage?: number; coverAlt?: string; category?: number; primaryProduct?: number
  relatedProducts?: number[]; relatedArticles?: number[]; seoTitle?: string; seoDescription?: string; focusKeyword?: string
  supportingKeywords?: { keyword: string }[]; noindex?: boolean; legacy?: Record<string, unknown>
}

export type BlogVersion = BlogFields & { id: number; createdAt: string; body: string }
export type BlogArticle = { id: number; versions: BlogVersion[]; showOnHome?: boolean; publicVersion?: number; publishedAt?: string; releasedAt?: string }
export type BlogPermission = 'review' | 'publish'
export type BlogAction = 'submit' | 'approve' | 'reject' | 'publish' | 'withdraw'
export type BlogReceipt = { fingerprint: string; result: unknown }
export type BlogEvent = {
  postId: number; versionId: number; actor: number | null; status: string; at: string; hash: string
  comments?: string; topicConfirmed?: boolean; publishedVersionId?: number; publicUrl?: string
  legacySnapshot?: string; legacy?: Record<string, unknown>
}

export type BlogState = {
  schema: 1
  articles: Record<string, BlogArticle>
  categories: Record<string, BlogCategory>
  grants: Record<string, BlogPermission[]>
  slugClaims: Record<string, number>
  events: BlogEvent[]
  receipts: Record<string, BlogReceipt>
  mapping: Record<string, number | null>
}

export function emptyBlogState(): BlogState {
  return { schema: 1, articles: {}, categories: {}, grants: {}, slugClaims: {}, events: [], receipts: {}, mapping: {} }
}

const HEAD = 'current.json'

export class BlogRepository {
  constructor(private readonly files: BlogFiles | null) {}

  private storage() {
    if (!this.files) throw new APIError('BLOG_STORAGE_NOT_CONFIGURED', 503)
    return this.files
  }

  async state() {
    return (await this.readHead()).state
  }

  private async readHead() {
    const file = await this.files?.read(HEAD)
    if (!file) return { state: emptyBlogState(), etag: null }
    const head = JSON.parse(file.text) as { manifest?: string; hash?: string }
    if (!head.manifest || !/^manifests\/[a-f0-9-]+\.json$/.test(head.manifest)) throw new Error('BLOG_INVALID_HEAD')
    const manifest = await this.storage().read(head.manifest)
    if (!manifest || digest(manifest.text) !== head.hash) throw new Error('BLOG_INVALID_MANIFEST')
    const state = JSON.parse(manifest.text) as BlogState
    if (state.schema !== 1) throw new Error('BLOG_UNSUPPORTED_SCHEMA')
    return { state, etag: file.etag }
  }

  async storeBody(markdown: string) {
    const hash = digest(markdown)
    const path = 'bodies/' + hash + '.md'
    const files = this.storage()
    const existing = await files.read(path)
    if (!existing && await files.write(path, markdown, null)) return hash
    if ((existing ?? await files.read(path))?.text !== markdown) throw new Error('BLOG_BODY_MISMATCH')
    return hash
  }

  async body(hash: string) {
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('BLOG_INVALID_BODY_REFERENCE')
    const object = await this.storage().read('bodies/' + hash + '.md')
    if (!object || digest(object.text) !== hash) throw new Error('BLOG_INVALID_BODY')
    return object.text
  }

  async mutate<T>(receiptKey: string, fingerprint: string, change: (state: BlogState) => T | Promise<T>, authorize: (state: BlogState) => boolean = () => true): Promise<T> {
    const files = this.storage()
    const prior = (state: BlogState) => {
      const receipt = state.receipts[receiptKey]
      if (receipt && receipt.fingerprint !== fingerprint) throw new APIError('REQUEST_KEY_CONFLICT', 409)
      return receipt
    }
    for (let attempt = 0; attempt < 8; attempt++) {
      const { state, etag } = await this.readHead()
      if (!authorize(state)) throw new APIError('FORBIDDEN', 403)
      const previous = prior(state)
      if (previous) return previous.result as T
      const result = await change(state)
      state.receipts[receiptKey] = { fingerprint, result }
      const text = JSON.stringify(state)
      const manifest = 'manifests/' + randomUUID() + '.json'
      if (!await files.write(manifest, text, null)) throw new Error('BLOG_MANIFEST_COLLISION')
      try {
        if (await files.write(HEAD, JSON.stringify({ manifest, hash: digest(text) }), etag)) return result
      } catch {
        const observed = await this.state().catch(() => null)
        const receipt = observed && authorize(observed) && prior(observed)
        if (receipt) return receipt.result as T
        throw new APIError('COMMIT_OUTCOME_UNKNOWN', 503)
      }
    }
    throw new APIError('CONCURRENT_UPDATE_RETRY', 409)
  }
}

export function blogRepository() {
  return new BlogRepository(configuredBlogFiles())
}
