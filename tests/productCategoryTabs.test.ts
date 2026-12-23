import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Where } from 'payload'
import { expect, it, vi } from 'vitest'
import { ProductCategoryTabs } from '@/admin/components/ProductCategoryTabs'
import { productFilters } from '@/admin/components/productFilters'

it('switches line group filters without retaining stale product IDs', () => {
  const where = productFilters().select('production-lines', [11, 42])
  expect(productFilters(where).ids).toEqual([11, 42])
  expect(productFilters(where).select('all')).toEqual({})
  expect(productFilters(productFilters(where).select('standalone-machine')).ids).toBeUndefined()
})

const query = vi.hoisted(() => ({ where: {} as Where }))
vi.mock('@payloadcms/ui', () => ({ useListQuery: () => ({ query }) }))

it('renders the selected product category from the current list query', () => {
  for (const [value, label] of [['all', '全部产品'], ['production-lines', '生产线'], ['standalone-machine', '单机设备']] as const) {
    query.where = productFilters(query.where).select(value)
    const html = renderToStaticMarkup(createElement(ProductCategoryTabs))
    expect(html).toContain('aria-pressed="true">' + label + '</button>')
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
  }
})

it('keeps older uncategorized records with production lines and clears the category', () => {
  const where = productFilters().select('production-lines')
  expect(where).toEqual({ or: [{ and: [{ category: { not_equals: 'standalone-machine' } }] }] })
  expect(productFilters(where).select('all')).toEqual({})
})

it('preserves independent filters across every OR group without accumulating categories', () => {
  const where: { or: { and: Where[] }[] } = { or: [{ and: [{ _status: { equals: 'draft' } }] }, { and: [{ name: { like: 'Garlic' } }] }] }
  const lines = productFilters(where).select('production-lines')
  const machines = productFilters(lines).select('standalone-machine')
  expect(machines).toEqual({ or: where.or.map(group => ({ and: [...group.and, { category: { equals: 'standalone-machine' } }] })) })
  expect(productFilters(machines).select('all')).toEqual(where)
})
