import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { GarlicWorkflow } from '@/components/GarlicWorkflow'

function render(text: string) {
  const data = { root: { children: [{ type: 'paragraph', children: [{ text }] }] } }
  return renderToStaticMarkup(createElement(GarlicWorkflow, { data }))
}

it('separates the four existing operations from the three possible outputs', () => {
  const html = render('Our garlic processing line starts with garlic bulb separation, followed by washing, peeling and sorting. Whole cloves, garlic slices, garlic paste or garlic powder.')
  const [steps, outputs] = html.split('</ol>')
  expect(steps.match(/<li>/g)).toHaveLength(4)
  expect(steps.match(/<svg/g)).toHaveLength(3)
  expect(steps).toMatch(/01.*garlic bulb separation.*02.*washing.*03.*peeling.*04.*sorting/)
  expect(outputs).toContain('<ul><li>Garlic Slices</li><li>Garlic Paste</li><li>Garlic Powder</li></ul>')
})

it('uses edited CMS values and removes obsolete branches', () => {
  const html = render('Line starts with separation, followed by sorting and washing. Garlic paste.')
  expect(html).toMatch(/separation.*sorting.*washing.*Garlic Paste/)
  expect(html).not.toMatch(/peeling|Garlic Slices|Garlic Powder/)
  expect(render('Sorting → Peeling')).toMatch(/Sorting.*Peeling/)
  expect(render('')).toBe('')
  expect(render('General introduction only.')).toBe('')
})
