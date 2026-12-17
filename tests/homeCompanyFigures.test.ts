import { expect, it } from 'vitest'

import { homeCompanyFigures } from '@/content/homepage'

const approved = [
  { value: '20+', label: 'Countries & Regions' },
  { value: '10+', label: 'R&D Engineers' },
  { value: '300+', label: 'Enterprise Customers' },
]

it('uses verified defaults only if no complete CMS row is available', () => {
  const expected = approved.map((item) => ({ ...item, index: null }))
  expect(homeCompanyFigures()).toEqual(expected)
  expect(homeCompanyFigures([])).toEqual(expected)
  expect(homeCompanyFigures([{ value: '800+' }, { value: '  ', label: 'Incomplete' }])).toEqual(expected)
})

it('displays complete CMS rows without notes and preserves CMS order and field indices', () => {
  const rows = [{ value: ' 30+ ', label: ' Countries & regions ' }, { value: '', label: 'Incomplete' }, approved[2]]
  expect(homeCompanyFigures(rows)).toEqual([{ value: '30+', label: 'Countries & regions', index: 0 }, { ...approved[2], index: 2 }])
})

it('displays all three rows with the label spacing and capitalization used in the CMS', () => {
  const rows = [approved[0], { value: '10+', label: 'R& D Engineers' }, { value: '300+', label: 'Enterprise customers' }]
  expect(homeCompanyFigures(rows)).toEqual(rows.map((row, index) => ({ ...row, index })))
})

it('does not render any information from existing private notes', () => {
  const rows = [
    { value: ' 7 ', label: ' Test ', source: '历史内部资料' },
    { value: ' ', label: 'Incomplete', source: '历史内部资料' },
  ]
  expect(homeCompanyFigures(rows)).toEqual([{ value: '7', label: 'Test', index: 0 }])
})
