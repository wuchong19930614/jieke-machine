import { expect, it } from 'vitest'

import { homeCompanyFigures } from '@/content/homepage'

const approved = [
  { value: '20+', label: 'Countries & Regions' },
  { value: '10+', label: 'R&D Engineers' },
  { value: '300+', label: 'Enterprise Customers' },
]

it('uses the approved homepage figures for missing or unverified data, never the seed numbers', () => {
  const expected = approved.map((item) => ({ ...item, index: null }))
  expect(homeCompanyFigures()).toEqual(expected)
  expect(homeCompanyFigures([])).toEqual(expected)
  expect(homeCompanyFigures([{ value: '800+', label: 'Lines Delivered' }])).toEqual(expected)
})

it('accepts previously approved pairs without new evidence and preserves CMS order and field indices', () => {
  const rows = [approved[2], { value: '99+', label: 'Countries & Regions' }, approved[0]]
  expect(homeCompanyFigures(rows)).toEqual([{ ...approved[2], index: 0 }, { ...approved[0], index: 2 }])
})

it('displays all three approved metrics with the label formatting used in the CMS', () => {
  const rows = [
    approved[0],
    { value: '10+', label: 'R& D Engineers' },
    { value: '300+', label: 'Enterprise customers' },
  ]
  expect(homeCompanyFigures(rows)).toEqual(rows.map((row, index) => ({ ...row, index })))
})

it('allows formatting differences without accepting changed numbers or mismatched labels', () => {
  const rows = [
    { value: '300+', label: 'Enterprise\u00a0 customers' },
    { value: '1 0+', label: 'R&D Engineers' },
    { value: '20+', label: 'R & D Engineers' },
    { value: '10+', label: 'R & D\u200b Engineers' },
    { value: '20 +', label: 'Countries&Regions' },
  ]
  expect(homeCompanyFigures(rows)).toEqual([0, 3, 4].map(index => ({ ...rows[index], index })))
})

it('keeps custom figures with a source and rejects mismatches without publishing internal notes', () => {
  expect(homeCompanyFigures([
    { value: '20+', label: 'Other', source: ' ' },
    { value: ' 7 ', label: ' Test ', source: 'internal record' },
    { value: ' ', label: 'Incomplete', source: 'internal record' },
  ])).toEqual([{ value: '7', label: 'Test', index: 1 }])
})
