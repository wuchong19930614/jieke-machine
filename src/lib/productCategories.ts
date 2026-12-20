export const PRODUCT_CATEGORIES = [
  { value: 'production-lines', label: 'Production Lines', adminLabel: 'Production Lines（生产线）' },
  { value: 'standalone-machine', label: 'Standalone Machines', adminLabel: 'Standalone Machine（单机设备）' },
] as const

export function productCategory(value: string | null | undefined) {
  return PRODUCT_CATEGORIES.find((category) => category.value === value) ?? PRODUCT_CATEGORIES[0]
}

// Only legacy records without an explicit choice inherit the original homepage selection.
export function machineOnHome(slug?: string | null, selected?: boolean | null) {
  return selected ?? (slug === 'tornado-cutting-machine')
}

export function groupProducts<T extends { category?: string | null }>(products: T[]) {
  return PRODUCT_CATEGORIES.map((category) => ({
    ...category,
    products: products.filter((product) => productCategory(product.category).value === category.value),
  }))
}

// Only reorder eligible products. Stable sorting keeps unconfigured items in catalog order.
export function orderByListCards<T extends { id: number }>(
  products: readonly T[],
  cards: ReadonlyMap<number, { cardIndex: number }>,
) {
  const rank = (product: T) => cards.get(product.id)?.cardIndex ?? Number.MAX_SAFE_INTEGER
  return [...products].sort((a, b) => rank(a) - rank(b))
}
