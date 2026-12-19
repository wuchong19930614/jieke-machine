import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import HomePageView from '@/app/(frontend)/page'
import { defaultsOf } from '@/content/defineTexts'
import { UI_BANNER, UI_CASE_LIST, UI_COMMON } from '@/content/texts'
import { textStyleId } from '@/lib/textStyle'

const fixtures = vi.hoisted(() => ({
  style: { size: 47, sizeMobile: 31, color: '#214365', weight: 700 },
  home: {
    sections: undefined as { module: string; visible?: boolean; columns?: string; mobileColumns?: string }[] | undefined,
    banners: { slides: [{ title: 'Banner title', description: 'Banner description' }] },
    aboutIntro: { summary: 'Company profile summary' },
    standalone: { title: 'Machine lineup' },
    guides: { buttonText: 'Browse our guides' },
    inquiry: { whatsappText: 'Ask on WhatsApp' },
  },
  catalog: [
    { id: 1, slug: 'spicy-bar-production-line', name: 'Latiao production line', category: 'production-lines' },
    { id: 2, slug: 'tornado-cutting-machine', name: 'Tornado cutting machine', category: 'standalone-machine', homeCard: { title: 'Tornado cutter title', summary: 'Tornado cutter summary' }, listSummaryStyle: { size: 79 } },
  ],
}))

// React's RSC cache is inactive in a standalone Node HTML render. Simulate its request-local cache
// for this one request; keep the production CSS/locator logic and the real page JSX.
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  const cache: typeof react.cache = fn => {
    let result: unknown
    let hasResult = false
    return ((...args: unknown[]) => {
      if (!hasResult) {
        result = Reflect.apply(fn, undefined, args)
        hasResult = true
      }
      return result
    }) as unknown as typeof fn
  }
  return { ...react, cache }
})

vi.mock('@/lib/data', () => ({
  isDraft: async () => false,
  getHomePage: async () => ({
    ...fixtures.home,
    banners: { slides: [{ ...fixtures.home.banners.slides[0], descriptionStyle: fixtures.style }] },
    aboutIntro: { ...fixtures.home.aboutIntro, summaryStyle: fixtures.style },
    standalone: { ...fixtures.home.standalone, titleStyle: fixtures.style },
    guides: { ...fixtures.home.guides, buttonTextStyle: fixtures.style },
    inquiry: { ...fixtures.home.inquiry, whatsappTextStyle: fixtures.style },
  }),
  getProducts: async () => fixtures.catalog.map(item =>
    item.homeCard ? { ...item, homeCard: { ...item.homeCard, titleStyle: fixtures.style, summaryStyle: fixtures.style } } : item),
  getHomeCases: async () => [],
  getSettings: async () => ({ companyName: 'Fixture manufacturer', email: 'testing@example.invalid', whatsapp: '+8600000000000' }),
  getUiTexts: async () => ({ common: defaultsOf(UI_COMMON), banner: defaultsOf(UI_BANNER), caseList: defaultsOf(UI_CASE_LIST) }),
}))

vi.mock('@/lib/payload', () => ({ getPayloadClient: async () => ({}) }))
vi.mock('@/lib/server/blogPublic', () => ({
  blogPath: (slug?: string) => slug ? '/blog/' + slug + '/' : '/blog/',
  getPublicBlogPosts: async () => ({ docs: [] }),
}))

describe('homepage typography output', () => {
  it('renders the selected order, visibility and independent card counts', async () => {
    fixtures.home.sections = [
      { module: 'standalone', columns: '2', mobileColumns: '1' },
      { module: 'featuredCases', visible: false },
      { module: 'productLines', columns: '4', mobileColumns: '2' },
    ]
    try {
      const html = renderToStaticMarkup(await HomePageView())
      expect(html).toContain('id="standalone-equipment"')
      expect(html.indexOf('id="standalone-equipment"')).toBeLessThan(html.indexOf('id="lines"'))
      expect(html).not.toContain('id="cases"')
      expect(html).toContain('--catalog-columns:2;--catalog-mobile:1')
      expect(html).toContain('--catalog-columns:4;--catalog-mobile:2')
    } finally {
      fixtures.home.sections = undefined
    }
  })

  it('uses CMS styles for configurable copy and related product cards without changing public order', async () => {
    const html = renderToStaticMarkup(await HomePageView())
    const check = (doc: string, path: string, caption: string) => {
      const id = textStyleId(doc + '#' + path)
      // Check actual HTML element and CSS, not only the existence of a CMS control.
      expect(html).toMatch(new RegExp('<[^>]+data-ts="' + id + '"[^>]*>(?:<[^>]+>)*' + caption))
      const selector = ('[data-ts="' + id + '"]').repeat(5)
      expect(html).toContain(selector + '{font-size:max(8px, calc(47px')
      expect(html).toContain('@media (max-width:767px){' + selector + '{font-size:max(8px, calc(31px')
    }
    check('global:home-page', 'banners.slides.0.description', 'Banner description')
    check('global:home-page', 'aboutIntro.summary', 'Company profile summary')
    check('global:home-page', 'standalone.title', 'Machine lineup')
    check('global:home-page', 'guides.buttonText', 'Browse our guides')
    check('global:home-page', 'inquiry.whatsappText', 'Ask on WhatsApp')
    check('products:2', 'homeCard.title', 'Tornado cutter title')
    check('products:2', 'homeCard.summary', 'Tornado cutter summary')
    expect(html).not.toContain('data-ts="' + textStyleId('products:2#listSummary') + '"')
    expect(html).not.toContain('data-locate=')

    const order = ['data-slide-index="0"', 'id="lines"', 'id="company-stats"', 'id="company"', 'id="cases"', 'id="standalone-equipment"', 'id="guides"', 'id="quote"']
      .map(marker => html.indexOf(marker))
    expect(order.every(position => position >= 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })
})
