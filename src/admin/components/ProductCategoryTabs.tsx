'use client'

import { rootFor } from '@/lib/listGroups'
import { useListQuery } from '@payloadcms/ui'
import { PRODUCT_CATEGORIES } from '@/lib/productCategories'
import { useLineList } from '../views/LinesEditor'
import { productFilters } from './productFilters'

const tabs = [
  { value: 'all', label: '全部产品' },
  ...PRODUCT_CATEGORIES.map(({ value, adminLabel }) => ({
    value,
    label: adminLabel.match(/（(.+)）/)?.[1] ?? adminLabel,
  })),
] as const

export function ProductCategoryTabs() {
  const { query, handleWhereChange } = useListQuery()
  const { active, select, ids } = productFilters(query?.where)
  const catalog = useLineList()
  const groups = catalog?.draft.categories.filter((c) => !c.parent) ?? []
  const members = (id: string) =>
    catalog?.products.filter((p) => !p.machine && rootFor(p, catalog.draft)?.id === id).map((p) => p.id) ?? []
  return (
    <div className="jk-product-tabs" role="group" aria-label="按产品归属筛选">
      {tabs.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={active === value}
          onClick={() => void handleWhereChange?.(select(value))}
        >
          {label}
        </button>
      ))}
      {catalog && !catalog.readOnly && active !== 'standalone-machine' && (
        <select
          aria-label="按生产线大类筛选"
          value={ids ? (groups.find((c) => members(c.id).join() === ids.join())?.id ?? '') : ''}
          onChange={(e) =>
            void handleWhereChange?.(select('production-lines', e.target.value ? members(e.target.value) : undefined))
          }
        >
          <option value="">全部生产线大类</option>
          {groups.map((c) => (
            <option key={c.id} value={c.id} disabled={!members(c.id).length}>
              {c.name}（{members(c.id).length}）
            </option>
          ))}
        </select>
      )}
    </div>
  )
}
