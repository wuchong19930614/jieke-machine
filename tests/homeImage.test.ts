// @vitest-environment happy-dom
import { act, createElement, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { HomeImageField } from '@/admin/components/HomeImageField'

const form = vi.hoisted(() => ({
  fields: {} as Record<string, { value: number | null; initialValue: number | null }>,
  dispatch: vi.fn(),
}))

vi.mock('@payloadcms/ui', () => ({
  UploadField: () => null,
  useFormFields: (select: (state: [typeof form.fields, typeof form.dispatch]) => unknown) =>
    select([form.fields, form.dispatch]),
}))

it.each([
  ['banners.slides.2.desktopImage', 'banners.slides.2.mediaApproved', true],
  ['banners.slides.0.mobileImage', 'banners.slides.0.mediaApproved', true],
  ['factoryVideo.image', 'factoryVideo.status', 'approved'],
  ['homeCard.asset.image', 'homeCard.asset.status', 'approved'],
  ['homeAsset.image', 'homeAsset.status', 'approved'],
])('switches only the edited image slot %s', (path, target, value) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const root = createRoot(document.createElement('div'))
  const render = (id: number | null, readOnly = false) => {
    form.fields[path] = { value: id, initialValue: 1 }
    const props = { path, readOnly } as ComponentProps<typeof HomeImageField>
    act(() => root.render(createElement(HomeImageField, props)))
  }
  try {
    form.dispatch.mockClear()
    render(1)
    render(null)
    expect(form.dispatch).not.toHaveBeenCalled()
    render(2)
    expect(form.dispatch).toHaveBeenCalledWith({ type: 'UPDATE', path: target, value })
    render(2)
    render(3, true)
    expect(form.dispatch).toHaveBeenCalledTimes(1)
  } finally {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})
