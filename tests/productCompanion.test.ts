// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { ProductCompanion } from '@/admin/components/ProductCompanion'
import { companionFor, companionLabel } from '@/lib/productCompanion'
import { typographyStorage, writeStoredStyle } from '@/lib/editorTypographyStorage'

const fields = vi.hoisted(() => ({ slug: { value: '3123' }, nameStyle: { value: { size: 32 } as unknown } }))
vi.mock('@payloadcms/ui', () => ({
  useFormFields: (select: (state: [typeof fields]) => unknown) => select([fields]),
  useForm: () => ({ getField: () => fields.nameStyle }),
  useField: () => ({ value: fields.nameStyle.value, setValue: (v: unknown) => { fields.nameStyle.value = v } }),
}))
vi.mock('@/admin/components/TextStyleField', () => ({ TextStyleEditor: () => null }))

it('edits, reopens and clears the link without affecting product typography', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  const root = createRoot(host)
  const render = async () => { await act(() => root.render(createElement(ProductCompanion))) }
  try {
    await render()
    const input = host.querySelector('input')!
    expect(input.value).toBe('Explore the vegetable shredding step')
    for (const label of ['View the shredder', '']) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, label)
      input.dispatchEvent(new Event('input', { bubbles: true }))
      expect(fields.nameStyle.value).toMatchObject({ size: 32 })
      const styled = writeStoredStyle(fields.nameStyle.value, { size: 16 }, typographyStorage('products', 'companionLabelStyle'))
      fields.nameStyle.value = writeStoredStyle(styled, { size: 32 }, null)
      expect(companionLabel(fields.nameStyle.value, 'fallback')).toBe(label)
      await render()
      expect(input.value).toBe(label)
    }
    fields.slug.value = '123'
    await render()
    expect(host.querySelector('input')).toBeNull()
    expect(companionFor('tornado-cutting-machine')?.slug).toBe('3123')
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
