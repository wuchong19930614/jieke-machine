// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { HomeLineCards } from '@/admin/components/HomeLineCards'
import { lineCards } from '@/lib/homeLineCards'

const fields = vi.hoisted(() => ({
  'sections.3.module': { value: 'productLines' },
  'sections.3.columns': { value: '3' },
  'productLines.titleStyle': { value: { size: 42 } },
}))
vi.mock('@payloadcms/ui', () => ({
  useForm: () => ({ getField: (key: keyof typeof fields) => fields[key] }),
  useFormFields: (fn: (state: [typeof fields]) => unknown) => fn([fields]),
  useField: ({ path }: { path: keyof typeof fields }) => ({
    value: fields[path].value, setValue: (value: string) => Object.assign(fields[path], { value }),
  }),
  useListDrawer: () => [
    ({ onSelect }: { onSelect: (v: unknown) => void }) => createElement('button', {
      className: 'pick', onClick: () => onSelect({ doc: { id: 55, mimeType: 'image/jpeg' } }),
    }), null, { closeDrawer: vi.fn() },
  ],
}))

it('edits the correct section and keeps individual images, titles and buttons after reopening', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', async () => Response.json({ url: '/photo.jpg' }))
  const host = document.createElement('div')
  const root = createRoot(host)
  try {
    await act(() => root.render(createElement(HomeLineCards)))
    const select = host.querySelector('select')!
    expect([...select.options].map(o => o.value)).toEqual(['1', '2', '3', '4'])
    select.value = '1'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(fields['sections.3.columns'].value).toBe('1')
    expect(host.querySelectorAll('details')).toHaveLength(4)
    const inputs = host.querySelectorAll('input')
    for (const [i, value] of ['New title', 'New button', 'Second line'].entries()) {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(inputs[i], value)
      inputs[i].dispatchEvent(new Event('input', { bubbles: true }))
    }
    host.querySelector<HTMLButtonElement>('.pick')!.click()
    const saved = JSON.parse(JSON.stringify(fields['productLines.titleStyle'].value))
    expect(saved.size).toBe(42)
    expect(lineCards(saved)['spicy-bar-production-line']).toEqual({ title: 'New title', button: 'New button', imageId: 55 })
    expect(lineCards(saved)['3123'].title).toBe('Second line')
    await act(() => root.render(createElement(HomeLineCards, { key: 'reopen' })))
    expect(host.querySelector('img')?.getAttribute('src')).toBe('/photo.jpg')
    expect(host.querySelector('input')?.value).toBe('New title')
    Array.from(host.querySelectorAll('button')).find(b => b.textContent === '恢复默认图片')!.click()
    expect(lineCards(fields['productLines.titleStyle'].value)['spicy-bar-production-line'].imageId).toBeUndefined()
  } finally {
    await act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
