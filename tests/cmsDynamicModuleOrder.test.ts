import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { ProductEditorOrder } from '@/admin/components/ProductEditorOrder'
import { orderedSections } from '@/components/Section'
import { ABOUT_SECTIONS, PRODUCT_SECTIONS } from '@/lib/constants'

type Row = { module: string; visible?: boolean }
const form = vi.hoisted(() => ({ fields: {} as Record<string, { value: unknown }> }))

vi.mock('@payloadcms/ui', () => ({
  useDocumentInfo: () => ({ id: 9 }),
  useFormFields: (select: (state: [typeof form.fields]) => unknown) => select([form.fields]),
}))

function editorOrder(kind: 'product' | 'about', rows: Row[]): string[] {
  form.fields = Object.fromEntries(rows.flatMap(({ module, visible }, index) => [
    ['sections.' + index + '.module', { value: module }],
    ['sections.' + index + '.visible', { value: visible }],
  ]))
  const Editor = ProductEditorOrder as ComponentType<{ sectionKind?: string }>
  const html = renderToStaticMarkup(createElement(Editor, kind === 'about' ? { sectionKind: 'about' } : {}))
  return [...html.matchAll(new RegExp('\\.jk-' + kind + '-module-([A-Za-z]+)\\s*\\{\\s*order:\\s*(\\d+)', 'g'))]
    .sort((a, b) => Number(a[2]) - Number(b[2]))
    .map(match => match[1])
}

describe('dynamic module order in CMS', () => {
  it('keeps reordered visible product modules in the same order as the public renderer', () => {
    const rows = [
      { module: 'faqs', visible: true },
      { module: 'process', visible: false },
      { module: 'hero', visible: true },
      { module: 'inquiry', visible: true },
      { module: 'unknown', visible: true },
    ]
    const visible = orderedSections(rows, PRODUCT_SECTIONS).map(({ module }) => module)
    expect(visible).toEqual(['faqs', 'hero', 'inquiry'])
    const admin = editorOrder('product', rows)
    expect(admin.filter(module => visible.some(item => item === module))).toEqual(visible)
    expect(admin).not.toContain('unknown')
  })

  it('keeps reordered visible About Us modules in the same order as the public renderer', () => {
    const rows = [
      { module: 'capabilities', visible: true },
      { module: 'scenes', visible: false },
      { module: 'intro', visible: true },
    ]
    const visible = orderedSections(rows, ABOUT_SECTIONS).map(({ module }) => module)
    expect(visible).toEqual(['capabilities', 'intro'])
    expect(editorOrder('about', rows).filter(module => visible.some(item => item === module))).toEqual(visible)
  })
})

it('converts the legacy layout once and respects later removals, visibility and order', async () => {
  const { MACHINE_SECTIONS } = await import('@/lib/constants')
  const { productSections } = await import('@/lib/productSections')
  const old = MACHINE_SECTIONS.map(({ value }) => ({ module: value, visible: value !== 'video', device: 'desktop' }))
  expect(productSections(old, 'standalone-machine')).toEqual(old)
  const line = productSections(old, 'production-lines')
  expect(line.map(r => r.module)).toEqual(['hero', 'introduction', 'materials', 'process', 'equipment', 'video', 'relatedProducts', 'relatedCases', 'faqs', 'inquiry'])
  expect(line[5]).toMatchObject({ visible: false, device: 'desktop' })
  const custom = [...old].reverse()
  expect(productSections(custom, 'production-lines').filter(r => !['materials','equipment'].includes(r.module!)))
    .toEqual(custom.filter(r => line.some(item => item.module === r.module)))
  const selected = [line[4], line[0], line[5]]
  expect(productSections(selected, 'production-lines')).toEqual(selected)
  expect(orderedSections(selected, PRODUCT_SECTIONS).map(r => r.module)).toEqual(['equipment', 'hero'])
  expect(editorOrder('product', line)).toEqual(line.map(r => r.module))
})
