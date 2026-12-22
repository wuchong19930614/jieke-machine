import { expect, it } from 'vitest'
import { caseOrder } from '@/lib/caseOrder'
import { readStoredStyle, writeStoredStyle } from '@/lib/editorTypographyStorage'

it('keeps legacy case order and repairs incomplete, duplicate or unknown panel IDs', () => {
  expect(caseOrder(null)).toEqual(['heading', 'overview', 'photos', 'video', 'equipment', 'actions', 'home'])
  expect(caseOrder({ caseOrder: ['home', 'photos', 'photos', 'unknown'] })).toEqual([
    'home', 'photos', 'heading', 'overview', 'video', 'equipment', 'actions',
  ])
})

it('keeps each panel movable without changing other cases or losing the order on a font reset', () => {
  for (const id of caseOrder(null)) {
    const saved = { caseOrder: caseOrder(null).reverse(), size: 32 }
    saved.caseOrder = [id, ...saved.caseOrder.filter(key => key !== id)]
    expect(readStoredStyle(saved, null)).toEqual({ size: 32 })
    expect(caseOrder(writeStoredStyle(saved, null, null))).toEqual(saved.caseOrder)
    expect(caseOrder(null)[0]).toBe('heading')
  }
})
