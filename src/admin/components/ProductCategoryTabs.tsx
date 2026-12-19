'use client'

import { useListQuery } from '@payloadcms/ui'
import { PRODUCT_CATEGORIES } from '@/lib/productCategories'
import { productFilters } from './productFilters'

const tabs = [
  { value: 'all', label: '全部产品' },
  ...PRODUCT_CATEGORIES.map(({ value, adminLabel }) => ({
    value, label: adminLabel.match(/（(.+)）/)?.[1] ?? adminLabel,
  })),
] as const

export function ProductCategoryTabs() {
  const { query, handleWhereChange } = useListQuery()
  const { active, select } = productFilters(query?.where)
  return (
    <div className="jk-product-tabs" role="group" aria-label="按产品归属筛选">
      {tabs.map(({ value, label }) => (
        <button key={value} type="button" aria-pressed={active === value}
          onClick={() => void handleWhereChange?.(select(value))}>
          {label}
        </button>
      ))}
    </div>
  )
}
