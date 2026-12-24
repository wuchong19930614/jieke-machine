import { orderLineGroups, otherKey, listRoots, groupAnchor } from '../src/lib/listGroups'
import seed from '../src/lib/server/lineSeed.json'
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

it('moves sections and their links with the first visible card, keeping each group together', () => {
  const lines = ['123', '3123', 'food-drying-production-line', 'spicy-bar-production-line', '123']
    .map((slug, i) => ({ slug, id: i + 1 }))
  const catalog = { categories: seed, lines: {} }
  const roots = listRoots(seed, null)
  const other = { key: otherKey }
  function render(ids: number[]) {
    const cards = new Map(ids.map((id, cardIndex) => [id, { cardIndex }]))
    const { groups, grouped } = orderLineGroups(orderByListCards(lines, cards), catalog, cards, roots, other)
    return groups.map(({ key }) => [groupAnchor(key), grouped.get(key)?.map(p => p.id)])
  }
  expect(render([99,4,1,2,3])).toEqual([
    ['line-unassigned', [4]], ['line-garlic-processing-lines', [1,5]],
    ['line-fruit-vegetable-processing-lines', [2]], ['line-food-drying-production-lines', [3]],
  ])
  expect(render([3,5,4,1]).map(row => row[1])).toEqual([[3],[5,1],[4],[2]])
  expect(render([]).map(row => row[1])).toEqual([[2],[1,5],[3],[4]])
})
