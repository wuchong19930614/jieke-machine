import { HOME_PRODUCT_COPY } from '@/content/homepage'
import type { Catalog, Category } from './productionLines'
import type { TextStyle } from './textStyle'

export type GroupDisplay = {
  title?: string
  description?: string
  titleStyle?: TextStyle
  descriptionStyle?: TextStyle
  titleHidden?: boolean
  descriptionHidden?: boolean
  columns?: number
}

export const groupPath = 'listTexts.productionLinesStyle'
export const machineKey = 'standalone-machine'
export const otherKey = 'production-lines'
export const sizes = ['2400 × 1350', '1600 × 900', '1200 × 675', '960 × 540']
export function displaySettings(value: unknown, key: string): GroupDisplay {
  const raw = (value as { listGroups?: Record<string, GroupDisplay> } | null)?.listGroups?.[key]
  return {
    ...raw,
    title: typeof raw?.title === 'string' ? raw.title : '',
    description: typeof raw?.description === 'string' ? raw.description : undefined,
    columns: [1,2,3,4].includes(raw?.columns ?? 0) ? raw!.columns : 3,
  }
}
export function listGroup(key: string, name: string, description: string, stored: unknown) {
  const config = displaySettings(stored, key)
  return { ...config, key, title: config.title?.trim() || name, description: config.description ?? description }
}
export const groupAnchor = (key: string) => key === otherKey ? 'line-unassigned' : key
export const anchor = (key: string) => 'line-' + key
export function listRoots(categories: Category[], stored: unknown) {
  return categories.filter(c => !c.parent && c.enabled).map(c => listGroup(anchor(c.id), c.name, c.description, stored))
}

// Original homepage records predate ID assignments. An explicit assignment always wins.
const originalGroups: Record<string,string> = {
  garlic: 'garlic-processing-lines', produce: 'fruit-vegetable-processing-lines',
  drying: 'food-drying-production-lines', latiao: 'latiao-production-lines',
}
type ProductRef = { id: number; slug?: string | null }
export const legacyGroupSlug = (slug?: string | null) => originalGroups[HOME_PRODUCT_COPY.get(slug ?? '')?.image ?? '']
export function rootFor(product: ProductRef, catalog?: Catalog | null) {
  const assigned = catalog?.lines[product.id]?.category
  const legacy = legacyGroupSlug(product.slug)
  let node = catalog?.categories.find(c => assigned ? c.id === assigned : c.slug === legacy)
  const seen = new Set<string>()
  while (node?.parent) {
    if (seen.has(node.id)) return undefined
    seen.add(node.id)
    const parent = node.parent
    node = catalog?.categories.find(c => c.id === parent)
  }
  return node
}
export function groupFor(product: ProductRef, catalog?: Catalog | null) {
  const node = rootFor(product, catalog)
  return node ? anchor(node.id) : otherKey
}
// Rows are already ordered by the list editor. Only configured, visible cards
// move a section. Unranked sections keep the catalog's relative order.
export function orderLineGroups<T extends ProductRef, G extends { key: string }>(
  products: T[], catalog: Catalog | null | undefined, cards: ReadonlyMap<number, { cardIndex: number }>,
  roots: G[], other: G,
) {
  const grouped = new Map<string, T[]>()
  const ranks = new Map<string, number>()
  const keys = new Set(roots.map(g => g.key))
  for (const product of products) {
    const group = groupFor(product, catalog)
    const key = keys.has(group) ? group : other.key
    const rows = grouped.get(key) ?? []
    rows.push(product)
    grouped.set(key, rows)
    const card = cards.get(product.id)
    if (card && !ranks.has(key)) ranks.set(key, card.cardIndex)
  }
  const groups = grouped.has(other.key) ? [...roots, other] : [...roots]
  const rank = (g: G) => ranks.get(g.key) ?? Number.MAX_SAFE_INTEGER
  groups.sort((a, b) => rank(a) - rank(b))
  return { groups, grouped }
}

export const hiddenText = (style: unknown) => (style as { listHidden?: boolean } | null)?.listHidden === true

export function featuredProducts<T extends { id: number; slug: string; showOnHome?: boolean | null }>(
  lines: T[], catalog?: Catalog | null,
) {
  const eligible = lines.filter(p => p.showOnHome !== false)
  const featured = eligible.filter(p => HOME_PRODUCT_COPY.has(p.slug))
  const covered = new Set(featured.map(p => groupFor(p, catalog)))
  for (const product of eligible) {
    const key = groupFor(product, catalog)
    if (key === otherKey || covered.has(key)) continue
    covered.add(key)
    featured.push(product)
  }
  return featured
}
