'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'

import type { ProductSectionKey } from '@/lib/constants'
import { isProductSection, PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'

type Props = {
  id: string
  savedOrder: ProductSectionKey[]
  sections: Partial<Record<ProductSectionKey | 'materials' | 'equipment', ReactNode>>
}

export function ProductPreviewSections({ id, savedOrder, sections }: Props) {
  const [pending, setPending] = useState<{ id: string; order: ProductSectionKey[] }>()
  useEffect(() => {
    if (window.parent === window) return
    const onOrder = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return
      const data = event.data
      if (data?.type !== PRODUCT_PREVIEW_ORDER || data.id !== id || !Array.isArray(data.rows)) return
      const order = new Set<ProductSectionKey>()
      for (const row of data.rows) {
        if (row?.visible === true && isProductSection(row.module)) order.add(row.module)
      }
      setPending({ id, order: [...order] })
    }
    window.addEventListener('message', onOrder)
    window.parent.postMessage({ type: PRODUCT_PREVIEW_ORDER, id }, window.location.origin)
    return () => window.removeEventListener('message', onOrder)
  }, [id])

  const order: (ProductSectionKey | 'materials' | 'equipment')[] = [...(pending?.id === id ? pending.order : savedOrder)]
  for (const [key, after] of [['materials','introduction'],['equipment','process']] as const) {
    if (sections[key]) order.splice(order.includes(after) ? order.indexOf(after) + 1 : order.length, 0, key)
  }
  return order.map((module) => (
    <Fragment key={module}>{sections[module]}</Fragment>
  ))
}
