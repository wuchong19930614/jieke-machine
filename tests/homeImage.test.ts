// @vitest-environment happy-dom
import { act, createElement, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { HomeImageField } from '@/admin/components/HomeImageField'

import { bannerImages } from '@/lib/bannerImages'
import type { Media } from '@/payload-types'

const form = vi.hoisted(() => ({
  fields: {} as Record<string, { value: number | string | null; initialValue: number | string | null }>,
  dispatch: vi.fn(),
}))

vi.mock('@payloadcms/ui', () => ({
  UploadField: () => null,
  useFormFields: (select: (state: [typeof form.fields, typeof form.dispatch]) => unknown) =>
    select([form.fields, form.dispatch]),
}))

it.each([
  ['factory.image', 'factory.status', 'approved'],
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
    const altPath = target.replace(/status$/, 'alt')
    form.fields[altPath] = { value: 'Old image', initialValue: 'Old image' }
    render(1)
    render(null)
    expect(form.dispatch).not.toHaveBeenCalled()
    render(1)
    expect(form.dispatch).toHaveBeenCalledWith({ type: 'UPDATE', path: target, value })
    expect(form.dispatch).toHaveBeenCalledTimes(1)
    form.dispatch.mockClear()
    render(2)
    expect(form.dispatch).toHaveBeenCalledWith({ type: 'UPDATE', path: altPath, value: '' })
    expect(form.dispatch).toHaveBeenCalledWith({ type: 'UPDATE', path: target, value })
    render(2)
    render(3, true)
    expect(form.dispatch).toHaveBeenCalledTimes(2)
  } finally {
    act(() => root.unmount())
    vi.unstubAllGlobals()
  }
})

const photo = (id: number, updatedAt = 'v1') => ({ id, url: '/photo-' + id + '.jpg', updatedAt }) as Media

it('uses saved banner photos even with the legacy switch off or missing', () => {
  for (const mediaApproved of [false, null, undefined, true]) {
    const slide = { title: 'Banner', mediaApproved, desktopImage: photo(1), mobileImage: photo(2) }
    expect(bannerImages(slide).desktop?.url).toBe('/photo-1.jpg?v=v1')
    expect(bannerImages(slide).mobile?.url).toBe('/photo-2.jpg?v=v1')
  }
})

it('shares a single photo across devices and only falls back when neither file is available', () => {
  const base = { title: 'Banner' }
  const phone = bannerImages({ ...base, mobileImage: photo(2) })
  expect(phone.desktop).toBe(phone.mobile)
  expect(phone.desktop?.id).toBe(2)
  expect(bannerImages({ ...base, desktopImage: photo(1) }).mobile).toBeNull()
  expect(bannerImages(base)).toEqual({ desktop: null, mobile: null })
})

it('invalidates the image URL when the same media record changes', () => {
  const url = (version: string) => bannerImages({ title: 'Banner', desktopImage: photo(1, version) }).desktop?.url
  expect(url('v2')).not.toBe(url('v1'))
})
