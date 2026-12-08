import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import { getBlogPlan, normalizeBlogSlug, snapshotBlogVersion } from '@/lib/blogEditorial'
import { digest } from './blogFiles'
import { emptyBlogState, type BlogState, type BlogVersion } from './blogRepository'

type Row = Record<string, SQLOutputValue>
type Node = { type: string; children?: Node[]; text?: string; format?: number | string; tag?: string;
  listType?: string; start?: number; checked?: boolean; relationTo?: string; value?: number | { id: number };
  fields?: { alt?: string; decorative?: boolean; url?: string; doc?: { relationTo: string; value: number | { id: number } } } }

const str = (value: SQLOutputValue | undefined) => typeof value === 'string' ? value : undefined
const num = (value: SQLOutputValue | undefined) => typeof value === 'number' ? value : undefined
const escape = (value: string) => value.replace(/[\\*_[\]<>|~]/g, '\\$&')
const target = (url: string) => '<' + url.replaceAll(' ', '%20').replaceAll('<', '%3C').replaceAll('>', '%3E') + '>'
const record = (value?: number | { id: number }) => typeof value === 'number' ? value : value?.id
const tick = String.fromCharCode(96)
const fence = (text: string, min: number) => tick.repeat(Math.max(min, ...Array.from(text.matchAll(new RegExp(tick + '+', 'g')), (item) => item[0].length + 1)))

export function legacyMarkdown(root: Node, resolveLink: (collection: string, id: number) => { url: string; alt?: string }): string {
  function render(node: Node): string {
    const children = () => (node.children ?? []).map(render)
    const inline = () => children().join('')
    switch (node.type) {
      case 'root': return children().join('\n\n').trim()
      case 'paragraph': return inline()
      case 'linebreak': return '  \n'
      case 'horizontalrule': return '---'
      case 'heading': {
        if (!/^h[1-6]$/.test(node.tag ?? '')) throw new Error('Unsupported legacy heading')
        return '#'.repeat(Number(node.tag?.[1])) + ' ' + inline()
      }
      case 'quote': return inline().split('\n').map((line) => '> ' + line).join('\n')
      case 'text': {
        const raw = node.text ?? ''
        const format = Number(node.format) || 0
        if (format & ~23) throw new Error('Unsupported legacy text formatting: ' + format)
        if (format & 16) return fence(raw, 1) + ' ' + raw + ' ' + fence(raw, 1)
        let text = escape(raw)
        if (format & 1) text = '**' + text + '**'
        if (format & 2) text = '*' + text + '*'
        if (format & 4) text = '~~' + text + '~~'
        return text
      }
      case 'autolink':
      case 'link': {
        const doc = node.fields?.doc
        const id = record(doc?.value)
        const url = doc && id ? resolveLink(doc.relationTo, id).url : node.fields?.url
        if (!url) throw new Error('Legacy link has no destination')
        return '[' + inline() + '](' + target(url) + ')'
      }
      case 'upload': {
        const id = record(node.value)
        if (!id || node.relationTo !== 'media') throw new Error('Unresolved legacy upload')
        const media = resolveLink('media', id)
        const decorative = node.fields?.decorative
        const alt = decorative ? '' : node.fields?.alt ?? media.alt
        return '![' + escape(alt ?? '') + '](' + target(decorative ? media.url.split('#')[0] + '#decorative' : media.url) + ')'
      }
      case 'table': {
        const rows = (node.children ?? []).map((row) => (row.children ?? []).map((cell) => {
          if (cell.type !== 'tablecell' && cell.type !== 'table-cell') throw new Error('Unsupported legacy table cell')
          return (cell.children ?? []).map(render).join(' ').replace(/\r?\n/g, ' ')
        }))
        const width = rows[0]?.length ?? 0
        if (!width || rows.some((row) => row.length !== width)) throw new Error('Unsupported legacy table shape')
        const line = (row: string[]) => '| ' + row.join(' | ') + ' |'
        return [line(rows[0]), line(Array<string>(width).fill('---')), ...rows.slice(1).map(line)].join('\n')
      }
      case 'list': return (node.children ?? []).map((item, index) => {
        const marker = node.listType === 'number' ? String((node.start ?? 1) + index) + '. ' : node.listType === 'check' ? (item.checked ? '- [x] ' : '- [ ] ') : '- '
        const text = (item.children ?? []).map((child) => (child.type === 'list' ? '\n' : '') + render(child)).join('')
        return marker + text.replaceAll('\n', '\n' + ' '.repeat(marker.length))
      }).join('\n')
      case 'code': {
        const text = (node.children ?? []).map((child) => child.type === 'linebreak' ? '\n' : child.text ?? '').join('')
        return fence(text, 3) + '\n' + text + '\n' + fence(text, 3)
      }
      default: throw new Error('Unsupported legacy Lexical node: ' + node.type)
    }
  }
  return render(root)
}

export type BlogBundle = { state: BlogState; bodies: Record<string, string> }

function projectVersion(row: Row, relations: Row[], resolveLink: Parameters<typeof legacyMarkdown>[1]) {
  const id = Number(row.id)
  const plan = getBlogPlan(String(row.version_article_id))
  if (!plan || row.version_product_id !== plan.productId || row.version_target_page_id !== plan.targetPageId ||
      normalizeBlogSlug(String(row.version_slug)) !== row.version_slug || !row.version_title) throw new Error('Invalid legacy version: ' + id)
  const lexical = row.version_content ? JSON.parse(String(row.version_content)) : null
  let markdown: string
  try { markdown = lexical ? legacyMarkdown(lexical.root, resolveLink) : '' }
  catch (cause) { throw new Error('Markdown conversion failed for legacy version ' + id, { cause }) }
  const keywords: unknown = row.version_supporting_keywords ? JSON.parse(String(row.version_supporting_keywords)) : undefined
  if (keywords !== undefined && (!Array.isArray(keywords) || keywords.some((item) =>
      typeof item !== 'string' && (!item || typeof item.keyword !== 'string')))) throw new Error('Unsupported legacy keywords: ' + id)
  const related = (path: string, column: string) => relations.filter((item) => item.path === 'version.' + path).map((item) => Number(item[column]))
  if (relations.some((item) => !['version.relatedProducts', 'version.relatedArticles'].includes(String(item.path)))) throw new Error('Unknown legacy relationship path')
  const version: BlogVersion = {
    ...plan, id, slug: String(row.version_slug), title: String(row.version_title), body: digest(markdown),
    createdAt: String(row.created_at), category: num(row.version_category_id), primaryProduct: num(row.version_primary_product_id),
    coverImage: num(row.version_cover_image_id), coverAlt: str(row.version_cover_alt), excerpt: str(row.version_excerpt),
    author: str(row.version_author), seoTitle: str(row.version_seo_title), seoDescription: str(row.version_seo_description),
    focusKeyword: str(row.version_focus_keyword), noindex: Boolean(row.version_noindex),
    supportingKeywords: Array.isArray(keywords) ? keywords.map((item) => typeof item === 'string' ? { keyword: item } : item) : undefined,
    relatedProducts: related('relatedProducts', 'products_id'), relatedArticles: related('relatedArticles', 'blog_posts_id'),
    legacy: { status: row.version__status, updatedAt: row.version_updated_at, latest: row.latest },
  }
  return { version, markdown, legacyHash: snapshotBlogVersion({ ...version, supportingKeywords: keywords, content: lexical }).contentHash }
}

export function exportLegacyBlog(filename: string): BlogBundle {
  const db = new DatabaseSync(filename, { readOnly: true })
  try {
    db.exec('BEGIN')
    const rows = (query: string) => db.prepare(query).all()
    const schema = rows("SELECT name FROM sqlite_master WHERE type='table'")
    if (!schema.some((table) => table.name === 'blog_posts')) throw new Error('No article tables in source snapshot')
    const state = emptyBlogState()
    const bodies: Record<string, string> = {}
    function resolveLink(collection: string, id: number) {
      if (collection === 'media') {
        const asset = db.prepare('SELECT url, filename, alt FROM media WHERE id = ?').get(id)
        const url = asset && (str(asset.url) || (asset.filename && '/api/cms/media/file/' + encodeURIComponent(String(asset.filename))))
        if (url) return { url, alt: str(asset.alt) }
      }
      if (collection === 'products' || collection === 'cases' || collection === 'pages') {
        const item = db.prepare('SELECT slug FROM ' + collection + ' WHERE id = ?').get(id)
        if (item?.slug) return { url: (collection === 'pages' ? '/' : '/' + collection + '/') + item.slug + '/' }
      }
      throw new Error('Unresolved legacy relation: ' + collection + '/' + id)
    }

    for (const row of rows('SELECT * FROM blog_categories ORDER BY id')) {
      const id = Number(row.id)
      state.categories[id] = { id, name: String(row.name), slug: String(row.slug), description: String(row.description),
        enabled: Boolean(row.enabled), allowIndexing: Boolean(row.allow_indexing), sortOrder: num(row.sort_order) ?? 0,
        seoTitle: str(row.seo_title), seoDescription: str(row.seo_description), createdAt: String(row.created_at), updatedAt: String(row.updated_at) }
    }
    const relations = rows('SELECT * FROM _blog_posts_v_rels ORDER BY "order", id')
    const versions = rows('SELECT * FROM _blog_posts_v ORDER BY id')
    const mapped = new Map<number, ReturnType<typeof projectVersion>>()
    for (const post of rows('SELECT * FROM blog_posts ORDER BY id')) {
      const id = Number(post.id)
      const owned = versions.filter((row) => row.parent_id === id)
      if (!owned.length || owned.some((row) => row.version_article_id !== post.article_id)) throw new Error('Legacy article/version mismatch: ' + id)
      const ownedVersions = owned.map((row) => {
        const item = projectVersion(row, relations.filter((relation) => relation.parent_id === row.id), resolveLink)
        bodies[item.version.body] = item.markdown
        mapped.set(item.version.id, item)
        return item.version
      })
      const active = post._status === 'published' ? owned.filter((row) => row.version__status === 'published').at(-1) : undefined
      if (post._status === 'published' && (!active || active.version_slug !== post.slug || active.version_content !== post.content ||
          active.version_title !== post.title)) throw new Error('Legacy published version mismatch: ' + id)
      state.articles[id] = { id, versions: ownedVersions, publicVersion: active ? Number(active.id) : undefined,
        publishedAt: str(post.published_at), releasedAt: active ? str(active.version_updated_at) ?? str(post.updated_at) : undefined }
    }
    if (mapped.size !== versions.length) throw new Error('Orphaned legacy versions require reconciliation')
    for (const row of rows('SELECT * FROM blog_version_events ORDER BY id')) {
      const postId = Number(row.article_id)
      const versionId = Number(row.version_id)
      const sourceId = num(row.published_version_id) ?? versionId
      const original = mapped.get(sourceId)
      if (!original || !state.articles[postId]?.versions.some((item) => item.id === sourceId) ||
          digest(String(row.snapshot)) !== row.content_hash || original.legacyHash !== row.content_hash) {
        throw new Error('Legacy version evidence mismatch: event ' + row.id)
      }
      const { contentHash } = snapshotBlogVersion({ ...original.version, content: original.markdown })
      state.events.push({ postId, versionId, actor: num(row.actor_id) ?? null, status: String(row.review_status),
        at: String(row.created_at), hash: contentHash, comments: str(row.comments),
        topicConfirmed: Boolean(row.topic_confirmed), publicUrl: str(row.public_url), publishedVersionId: num(row.published_version_id),
        legacySnapshot: str(row.snapshot), legacy: { id: row.id, contentHash: row.content_hash, updatedAt: row.updated_at } })
    }
    for (const article of Object.values(state.articles)) {
      if (article.publicVersion && !state.events.some((item) => item.postId === article.id && item.status === 'published' && item.publishedVersionId === article.publicVersion)) {
        throw new Error('Legacy public version has no release evidence: ' + article.id)
      }
    }
    for (const row of rows('SELECT * FROM blog_slug_claims ORDER BY id')) {
      const owner = Object.values(state.articles).find((item) => item.versions[0]?.articleId === row.article_id)
      if (!owner || normalizeBlogSlug(String(row.slug)) !== row.slug) throw new Error('Unresolved legacy slug claim: ' + row.id)
      if (row.status !== 'draft') state.slugClaims[String(row.slug)] = owner.id
    }
    for (const row of rows('SELECT * FROM product_page_cms_mapping ORDER BY id')) {
      state.mapping[String(row.planning_product)] = row.status === 'verified' && !['P006', 'P007'].includes(String(row.planning_product)) ? num(row.product_id) ?? null : null
    }
    for (const row of rows('SELECT * FROM users_blog_permissions ORDER BY "order", id')) {
      if (row.value === 'review' || row.value === 'publish') (state.grants[String(row.parent_id)] ??= []).push(row.value)
    }
    for (const row of rows('SELECT * FROM blog_editorial_receipts ORDER BY actor_id, action, request_key')) {
      state.receipts[[row.actor_id, row.action, row.request_key].join(':')] = {
        fingerprint: digest(String(row.fingerprint)), result: JSON.parse(String(row.result)),
      }
    }
    return { state, bodies }
  } finally { db.close() }
}
