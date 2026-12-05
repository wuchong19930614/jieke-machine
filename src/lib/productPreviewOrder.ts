import { PRODUCT_SECTIONS, type ProductSectionKey } from '@/lib/constants'

export const PRODUCT_PREVIEW_ORDER = 'jetco-product-preview-order'

export function isProductSection(value: unknown): value is ProductSectionKey {
  return PRODUCT_SECTIONS.some((section) => section.value === value)
}
