// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { LineCategories, ProductAssignment, ProductCards, switchSections } from '@/admin/views/LinesEditor'
import { ProductPreviewSections, PreviewWorkflow } from '@/components/client/ProductPreviewSections'
import { PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'
import { blankLine, layoutFor } from '@/lib/productionLines'
import seed from '@/lib/server/lineSeed.json'

const dispatch = vi.hoisted(() => vi.fn())
const chooseType = vi.hoisted(() => vi.fn())
const bind = vi.hoisted(() => vi.fn())
vi.mock('@payloadcms/ui', () => ({
  useConfig: () => ({}),
  useForm: () => ({ getFields: () => ({}), dispatchFields: dispatch, setModified: vi.fn() }),
  useFormFields: (select: Function) => select([{ lineAssignment: { value: { revision: 5, category: 'garlic', cards: { materials: [], equipment: [] } } } }]),
  useField: ({ path }: { path: string }) => path === 'category'
    ? { value: 'production-lines', setValue: chooseType }
    : { setValue: bind },
  useAuth: () => ({ user: { role: 'admin' } }),
  useDocumentInfo: () => ({ id: 15 }),
  useListDrawer: () => [() => null, null, {}],
}))

it('offers only published roots and standalone in a single product dropdown', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const value = { draft: { categories: seed, lines: {} }, publishedIds: [seed[0].id, seed[1].id], revision: 3 }
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(value)))
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    await act(async () => root.render(createElement(ProductAssignment, {})))
    const select = container.querySelector('select')!
    expect([...select.options].map(o => o.value)).toEqual(['', 'id:' + seed[0].id, 'machine'])
    select.value = 'id:' + seed[0].id
    select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(bind).toHaveBeenLastCalledWith({ category: seed[0].id, revision: 3 })
    select.value = 'machine'
    select.dispatchEvent(new Event('change', { bubbles: true }))
    expect(chooseType).toHaveBeenLastCalledWith('standalone-machine')
    expect(bind).toHaveBeenLastCalledWith({ category: null, revision: 3 })
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('shows the hierarchy immediately and never binds a placeholder to the product form', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', async () => Response.json({
    readOnly: true, warning: '仅展示初始分类', draft: { categories: seed, lines: {} },
    products: [{ id: 15, name: 'Garlic line', machine: false, layout: layoutFor() }],
  }))
  const container = document.createElement('div')
  const root = createRoot(container)
  bind.mockClear()
  try {
    await act(async () => root.render(createElement(LineCategories)))
    expect(container.querySelector('details[open]#production-lines')).toBeTruthy()
    expect(container.querySelectorAll('li')).toHaveLength(11)
    expect(container.querySelectorAll('li li')).toHaveLength(8)
    expect(container.querySelector('button')).toBeNull()
    expect(container.textContent).toContain('只读')
    expect(bind).not.toHaveBeenCalled()
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('links to products, reorders categories and saves a draft without publishing', async () => {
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
    await act(async () => button('补齐五大类（草稿）').click())
    expect(container.textContent).toContain('Onion Processing Lines')
    expect(container.textContent).toContain('Latiao Production Lines')
    expect(container.textContent).toContain('Fresh-Cut Vegetable Processing Lines')
    expect(container.textContent).toContain(seed[1].name)
    expect(button('补齐五大类（草稿）')).toBeUndefined()
    expect(container.querySelector('#production-line-settings')).toBeNull()
    expect(container.querySelector('a[href="/admin/collections/products/15/"]')).toBeTruthy()
  } finally {
    await act(async () => root.unmount())
    container.remove()
    vi.unstubAllGlobals()
  }
})

it('renders only the matching parent draft, in selected order with branches and video fallback', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const frame = document.createElement('iframe')
  document.body.append(frame)
  const parent = frame.contentWindow!
  parent.postMessage = vi.fn()
  const rootNode = document.createElement('div')
  const root = createRoot(rootNode)
  const original = Object.getOwnPropertyDescriptor(window, 'parent')
  Object.defineProperty(window, 'parent', { value: parent, configurable: true })
  try {
    await act(async () =>
      root.render(
        createElement(ProductPreviewSections, {
          id: '15',
          isLine: true,
          savedOrder: ['hero', 'video'],
          sections: { hero: 'Title', video: 'Single', process: createElement(PreviewWorkflow, null, 'Legacy') },
        }),
      ),
    )
    const item = { name: 'Wash', image: null, description: '' }
    const line = {
      ...blankLine(),
      steps: [{ ...item, branches: [{ ...item, name: 'Peel' }] }],
      equipment: [{ ...item, name: 'Cutter', model: 'A1', machine: null, visible: true }],
      layout: [
        { key: 'equipment', visible: true },
        { key: 'process', visible: true },
        { key: 'hero', visible: false },
        { key: 'video', visible: true },
      ],
    }
    const send = async (id: string) =>
      act(async () => {
        window.dispatchEvent(
          new MessageEvent('message', {
            source: parent,
            origin: window.location.origin,
            data: { type: PRODUCT_PREVIEW_ORDER, id, rows: [], line },
          }),
        )
      })
    await send('16')
    expect(rootNode.textContent).toBe('TitleSingle')
    await send('15')
    expect(rootNode.textContent).toMatch(/Cutter.*Wash.*Peel.*Single/)
    expect(rootNode.textContent).not.toMatch(/Title|Legacy/)
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', {
        source: parent, origin: window.location.origin,
        data: { type: PRODUCT_PREVIEW_ORDER, id: '15', rows: [{ module: 'video', visible: true }, { module: 'hero', visible: true }] },
      }))
    })
    expect(rootNode.textContent).toBe('SingleTitle')
  } finally {
    await act(async () => root.unmount())
    if (original) Object.defineProperty(window, 'parent', original)
    else Reflect.deleteProperty(window, 'parent')
    frame.remove()
    vi.unstubAllGlobals()
  }
})

it('adds cards to the same product form and retains its category and revision', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const container = document.createElement('div')
  const root = createRoot(container)
  try {
    for (const kind of ['materials', 'equipment'] as const) {
      await act(async () => root.render(createElement(ProductCards, { kind })))
      await act(async () => container.querySelector('button')!.click())
      expect(dispatch).toHaveBeenLastCalledWith(expect.objectContaining({
        path: 'lineAssignment', value: expect.objectContaining({
          revision: 5, category: 'garlic',
          cards: expect.objectContaining({ [kind]: [expect.objectContaining({ name: '', image: null })] }),
        }),
      }))
    }
  } finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
  }
})

it('switches the native form between ten line rows and the full machine set', async () => {
  const { LINE_SECTIONS } = await import('@/lib/constants')
  const fields = {
    sections: { rows: LINE_SECTIONS.map(({ value }) => ({ id: value })) },
    ...Object.fromEntries(LINE_SECTIONS.map(({ value }, i) => ['sections.' + i + '.module', { value }])),
    'sections.5.visible': { value: false },
  }
  const machine = switchSections(fields, 'standalone-machine')
  expect(machine.sections.rows).toHaveLength(14)
  expect(machine['sections.8.visible'].value).toBe(false)
  const line = switchSections(machine, 'production-lines')
  expect(line.sections.rows).toHaveLength(10)
  expect(line['sections.5.visible'].value).toBe(false)
})
