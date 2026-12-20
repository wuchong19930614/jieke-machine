// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { LinesEditor } from '@/admin/views/LinesEditor'
import { layoutFor } from '@/lib/productionLines'
import seed from '@/lib/server/lineSeed.json'

vi.mock('@payloadcms/ui', () => ({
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
    await act(async () => root.render(createElement(LinesEditor)))
    await act(async () => button('↓').click())
    await choose('生产线产品', '15')
    await choose('所属分类', seed[3].id)
    await act(async () => button('保存全部草稿').click())
    const saved = JSON.parse(fetch.mock.calls[1][1].body)
    expect(saved.publish).toBe(false)
    expect(saved.catalog.categories[0].id).toBe(seed[3].id)
    expect(saved.catalog.lines[15].category).toBe(seed[3].id)
    expect(container.textContent).toContain('草稿已保存')
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})
