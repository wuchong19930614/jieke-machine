'use client'

import { Fragment, useEffect, useState, type ReactNode } from 'react'

import type { ProductSectionKey } from '@/lib/constants'
import { isProductSection, PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'

type Props = {
  id: string
  savedOrder: ProductSectionKey[]
  sections: Partial<Record<ProductSectionKey, ReactNode>>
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

  return (pending?.id === id ? pending.order : savedOrder).map((module) => (
    <Fragment key={module}>{sections[module]}</Fragment>
  ))
}
