import { afterEach, expect, it, vi } from 'vitest'

import { meaningful, productCopy } from '@/content/productSeo'
import type { Settings } from '@/lib/data'
import { buildMetadata } from '@/lib/seo'

afterEach(() => vi.unstubAllEnvs())

const settings = {
  seo: { titleTemplate: '{title}', defaultDescription: '' },
  companyName: 'JIEKE', allowIndexing: true, logo: { url: '/logo.png' },
} as Settings
const options = { settings, path: '/about/', pageName: 'About', description: 'Company profile' }

it('keeps preview blocked and uses one canonical URL for sharing', () => {
  vi.stubEnv('VERCEL_ENV', 'preview')
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.jetcomachinery.com/')
  const meta = buildMetadata({ ...options, seo: { seoTitle: '123', seoDescription: '111' } })
  expect(meta.title).toEqual({ absolute: 'About' })
  expect(meta.description).toBe('Company profile')
  expect(meta.alternates?.canonical).toBe('https://www.jetcomachinery.com/about/')
  expect(meta.openGraph?.url).toBe(meta.alternates?.canonical)
  expect(meta.openGraph?.images).toMatchObject([{ url: '/home-photos/factory.webp' }])
  expect(meta.robots).toMatchObject({ index: false })
})

it('honors site and page exclusions and manual metadata', () => {
  vi.stubEnv('VERCEL_ENV', 'production')
  const meta = buildMetadata({ ...options, seo: { noindex: true, seoTitle: 'Custom', seoDescription: 'Edited' } })
  expect(meta.robots).toMatchObject({ index: false })
  expect(meta.title).toEqual({ absolute: 'Custom' })
  expect(meta.description).toBe('Edited')
  expect(buildMetadata({ ...options, settings: { ...settings, allowIndexing: false } }).robots).toMatchObject({ index: false })
})

it('preserves a dedicated share image over the fallback', () => {
  const seo = { ogImage: { url: '/custom.png', alt: 'Packing line' } }
  expect(buildMetadata({ ...options, seo }).openGraph?.images).toMatchObject([{ url: '/custom.png', alt: 'Packing line' }])
})

it.each([
  ['spicy-bar-production-line', 'Spicy Snack Production Line', 'Latiao Production Line'],
  ['spicy-bar-production-line', 'Spicy Bar Production Line', 'Latiao Production Line'],
  ['3123', 'Fruits and Vegetables Production Line', 'Fruit and Vegetable Processing Line'],
  ['123', 'Garlic Processing Production Line', 'Garlic Processing Line'],
  ['food-drying-production-line', 'Food Drying Production Line', 'Food Drying Production Line'],
  ['tornado-cutting-machine', 'Tornado Cutting Machine', 'Tornado Cutting Machine'],
])('maps verified product %s only', (slug, name, title) => {
  const copy = productCopy(slug, name)
  expect(copy?.title).toBe(title)
  expect(meaningful(copy?.summary)).toBeTruthy()
  expect(productCopy(slug, 'A different product')).toBeUndefined()
})
