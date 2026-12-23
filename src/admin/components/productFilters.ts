import type { Where } from 'payload'
import { transformWhereQuery } from 'payload/shared'
import { PRODUCT_CATEGORIES } from '@/lib/productCategories'

const [lines, machines] = PRODUCT_CATEGORIES
export type ProductTab = 'all' | (typeof PRODUCT_CATEGORIES)[number]['value']

export function productFilters(where?: Where) {
  const groups = where && Object.keys(where).length ? transformWhereQuery(where).or ?? [] : []
  const categories = groups.map(group => {
    const rule = group.and?.find(condition => condition.category)?.category
    if (!rule || Array.isArray(rule)) return 'all'
    if (rule.equals === machines.value) return machines.value
    if (rule.equals === lines.value || rule.not_equals === machines.value) return lines.value
    return 'all'
  })
  const active = categories.length && categories.every(c => c === categories[0]) ? categories[0] : 'all'

  // Product IDs are positive. Reserve zero to distinguish this filter from user-defined ID rules.
  function selectedIDs(condition: Where) {
    const rule = condition.id
    if (!rule || Array.isArray(rule) || !Array.isArray(rule.in) || String(rule.in[0]) !== '0') return
    return rule.in.slice(1).map(Number)
  }
  const ids = groups[0]?.and?.map(selectedIDs).find(Boolean)
  function select(tab: ProductTab, assigned?: number[]): Where {
    // Payload combines OR groups. Apply the chosen category to every group.
    const or = (groups.length ? groups : [{ and: [] }]).map(group => {
      const and: Where[] = []
      for (const { category: _category, ...other } of group.and ?? []) {
        if (selectedIDs(other)) delete other.id
        if (Object.keys(other).length) and.push(other)
      }
      // As on the storefront, older records without a category belong to production lines.
      if (tab === lines.value) and.push({ category: { not_equals: machines.value } })
      if (tab === machines.value) and.push({ category: { equals: machines.value } })
      if (tab === lines.value && assigned) and.push({ id: { in: [0, ...assigned] } })
      return { and }
    })
    const remaining = or.filter(group => group.and.length)
    return remaining.length ? { or: remaining } : {}
  }
  return { active, select, ids }
}
