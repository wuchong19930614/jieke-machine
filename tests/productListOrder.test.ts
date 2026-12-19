import { expect, it } from 'vitest'
import { groupProducts, orderByListCards } from '../src/lib/productCategories'

const products = [1, 2, 3, 4, 5, 6].map(id => ({
  id, category: id <= 4 ? 'production-lines' : 'standalone-machine',
}))

function displayed(ids: number[]) {
  const cards = new Map(ids.map((id, cardIndex) => [id, { cardIndex }]))
  return groupProducts(orderByListCards(products, cards)).map(group => group.products.map(p => p.id))
}

it('follows card drag order inside each tab without changing the shared catalog', () => {
  expect(displayed([4, 6, 2, 5, 1, 3])).toEqual([[4, 2, 1, 3], [6, 5]])
  expect(displayed([2, 5, 4, 6, 1, 3])).toEqual([[2, 4, 1, 3], [5, 6]])
  expect(products.map(p => p.id)).toEqual([1, 2, 3, 4, 5, 6])
})

it('ignores unavailable products and keeps unconfigured products in their original order', () => {
  expect(displayed([99, 3])).toEqual([[3, 1, 2, 4], [5, 6]])
  expect(displayed([])).toEqual([[1, 2, 3, 4], [5, 6]])
})
