// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { LineCategories, ProductLineSettings } from '@/admin/views/LinesEditor'
import { layoutFor } from '@/lib/productionLines'
import seed from '@/lib/server/lineSeed.json'

vi.mock('@payloadcms/ui', () => ({
  useAuth: () => ({ user: { role: 'admin' } }),
  useDocumentInfo: () => ({ id: 15 }),
  useListDrawer: () => [() => null, null, {}],
}))

it('edits an ID association, reorders categories, and saves a draft without publishing', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const initial = {
    revision: 2,
    draft: { categories: seed, lines: {} },
    products: [{ id: 15, name: 'Garlic line', machine: false, layout: layoutFor() }],
  }
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(initial))
    .mockResolvedValueOnce(Response.json({ revision: 3 }))
    .mockResolvedValueOnce(Response.json(initial))
    .mockResolvedValueOnce(Response.json({ revision: 3 }))
  vi.stubGlobal('fetch', fetch)
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  const button = (label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent === label)!
  const choose = async (label: string, value: string) => {
    const control = [...container.querySelectorAll('label')]
      .find((x) => x.textContent?.startsWith(label))!
      .querySelector('select')!
    await act(async () => {
      control.value = value
      control.dispatchEvent(new Event('change', { bubbles: true }))
    })
  }
  try {
    const open = async (component: typeof LineCategories) => {
      await act(async () => root.render(createElement(component)))
      const panel = container.querySelector('details')!
      await act(async () => {
        panel.open = true
        panel.dispatchEvent(new Event('toggle'))
      })
    }
    await open(LineCategories)
    await act(async () => button('↓').click())
    await act(async () => button('保存设置草稿').click())
    const categories = JSON.parse(fetch.mock.calls[1][1].body)
    expect(categories.scope).toBe('categories')
    expect(categories.catalog.categories[0].id).toBe(seed[3].id)
    await open(ProductLineSettings)
    expect(container.textContent).not.toContain('生产线产品')
    expect(container.querySelector('button:not([type=button])')).toBeNull()
    await choose('所属分类', seed[3].id)
    await act(async () => button('保存设置草稿').click())
    const saved = JSON.parse(fetch.mock.calls[3][1].body)
    expect(saved.publish).toBe(false)
    expect(saved.scope).toBe('15')
    expect(saved.catalog.lines[15].category).toBe(seed[3].id)
    expect(container.textContent).toContain('草稿已保存')
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
