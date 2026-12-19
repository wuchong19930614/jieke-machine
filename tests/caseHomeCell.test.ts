// @vitest-environment happy-dom
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CaseHomeCell } from '@/admin/components/CaseHomeCell'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@payloadcms/ui', () => ({ toast }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

const request = vi.fn()
const navigate = vi.fn()
const container = document.createElement('div')
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('fetch', request)
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

function render(checked: boolean, status = 'published') {
  act(() => root.render(createElement('div', { onClick: navigate },
    createElement(CaseHomeCell, { cellData: checked, rowData: { id: 4, _status: status } }))))
  return container.querySelector('input')!
}

it.each([[false, 'published'], [true, 'published'], [false, 'draft']] as const)(
  'changes only the home flag from %s on a %s case', async (checked, status) => {
    const input = render(checked, status)
    request.mockResolvedValue(Response.json({ doc: { id: 4, _status: status, showOnHome: !checked } }))
    await act(async () => input.click())
    expect(request).toHaveBeenCalledWith('/api/cms/cases/4?depth=0&draft=' + (status === 'draft'),
      expect.objectContaining({
        method: 'PATCH',
        headers: expect.objectContaining({ 'x-jk-case-home': status + ':' + Number(checked) }),
        body: JSON.stringify({ showOnHome: !checked }),
      }))
    expect(input.checked).toBe(!checked)
    expect(navigate).not.toHaveBeenCalled()
    expect(toast.success).toHaveBeenCalledOnce()
  })

it.each([403, 409, 500, 200])('keeps prior state on rejected or invalid response %s', async status => {
  const input = render(true)
  request.mockResolvedValue(Response.json({}, { status }))
  await act(async () => input.click())
  expect(input.checked).toBe(true)
  expect(input.disabled).toBe(false)
  expect(toast.error).toHaveBeenCalledOnce()
})
