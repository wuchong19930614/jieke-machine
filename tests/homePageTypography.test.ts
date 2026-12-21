import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { writeStoredStyle } from '@/lib/editorTypographyStorage'
import HomePageView from '@/app/(frontend)/page'
import { defaultsOf } from '@/content/defineTexts'
import { UI_BANNER, UI_CASE_LIST, UI_COMMON } from '@/content/texts'
import { textStyleId } from '@/lib/textStyle'

const fixtures = vi.hoisted(() => ({
  request: 0,
  draft: false,
  style: { size: 47, sizeMobile: 31, color: '#214365', weight: 700 },
  home: {
    companyStats: {
      supplierLabel: 'Professional Food Machinery Manufacturer',
      supplierLabelStyle: { size: 52 },
      companyNameHidden: true,
    },
    productLines: undefined as { titleStyle?: unknown; buttonTextHidden?: boolean } | undefined,
    sections: undefined as { module: string; visible?: boolean; columns?: string; mobileColumns?: string }[] | undefined,
    banners: { slides: [{ title: 'Banner title', description: 'Banner description' }] },
    aboutIntro: { summary: 'Company profile summary' },
    standalone: { title: 'Machine lineup' },
    guides: { buttonText: 'Browse our guides' },
    inquiry: { whatsappText: 'Ask on WhatsApp' },
  },
  catalog: [
    { id: 1, slug: 'spicy-bar-production-line', name: 'Latiao production line', category: 'production-lines' },
    { id: 2, slug: 'tornado-cutting-machine', name: 'Tornado cutting machine', category: 'standalone-machine', homeCard: { featuredMachine: null as boolean | null, title: 'Tornado cutter title', summary: 'Tornado cutter summary' }, listSummaryStyle: { size: 79 } },
  ],
}))

// React's RSC cache is inactive in a standalone Node HTML render. Simulate its request-local cache
// for this one request; keep the production CSS/locator logic and the real page JSX.
vi.mock('react', async importOriginal => {
  const react = await importOriginal<typeof import('react')>()
  const cache: typeof react.cache = fn => {
    let result: unknown
    let lastRequest: number | undefined
    return ((...args: unknown[]) => {
      if (lastRequest !== fixtures.request) {
        result = Reflect.apply(fn, undefined, args)
        lastRequest = fixtures.request
      }
      return result
    }) as unknown as typeof fn
  }
  return { ...react, cache }
})

vi.mock('@/lib/data', () => ({
  isDraft: async () => fixtures.draft,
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

vi.mock('@/lib/payload', () => ({ getPayloadClient: async () => ({
  config: { globals: [] }, collections: {},
  find: async () => ({ docs: [{ id: 44, mimeType: 'image/png', url: '/custom.png', alt: 'Custom machine', width: 800, height: 600 }] }),
}) }))
vi.mock('@/lib/server/blogPublic', () => ({
  blogPath: (slug?: string) => slug ? '/blog/' + slug + '/' : '/blog/',
  getPublicBlogPosts: async () => ({ docs: [] }),
}))

describe('homepage typography output', () => {
  beforeEach(() => { fixtures.request++ })

  it.each([true, false])('applies the supplier label size on first render (draft=%s)', async draft => {
    fixtures.draft = draft
    try {
      const html = renderToStaticMarkup(await HomePageView())
      const id = textStyleId('global:home-page#companyStats.supplierLabel')
      const selector = `[data-ts="${id}"]`.repeat(5)
      expect(html).toMatch(new RegExp(`<span[^>]*data-ts="${id}"[^>]*>Professional Food Machinery Manufacturer</span>`))
      expect(html).toContain(selector + '{font-size:max(8px, calc(52px')
      expect(html).toContain('@media (max-width:767px){' + selector + '{font-size:max(8px, calc(44px')
    } finally {
      fixtures.draft = false
    }
  })

  it('targets the correct homepage title and button after production lines change order', async () => {
    fixtures.draft = true
    fixtures.catalog.unshift({ id: 3, slug: '123', name: 'Garlic Processing Line', category: 'production-lines' })
    fixtures.home.productLines = { titleStyle: { lineCards: {
      '123': { title: 'Garlic custom', button: 'Inspect garlic' },
      'spicy-bar-production-line': { title: 'Latiao custom', button: 'Inspect latiao' },
    } } }
    try {
      const html = renderToStaticMarkup(await HomePageView())
      const cards = html.match(/<article class="lp-catalog-card"[\s\S]*?<\/article>/g) ?? []
      for (const [slug, name] of [['123', 'Garlic'], ['spicy-bar-production-line', 'Latiao']]) {
        const card = cards.find(c => c.includes(name + ' custom</a>'))
        expect(card).toContain('data-locate="global:home-page#productLines.lineCardEditor.' + slug + '.title"')
        expect(card).toContain('data-locate="global:home-page#productLines.buttonText.' + slug + '"')
        expect(card).toContain('Inspect ' + name.toLowerCase())
      }
    } finally {
      fixtures.catalog.shift()
      fixtures.home.productLines = undefined
      fixtures.draft = false
    }
  })

  it('links only the visible banner button and leaves no link when hidden', async () => {
    const original = fixtures.home.banners.slides[0]
    const slide = { ...original, quoteButtonText: 'About us', link: { type: 'page', page: '/about/', newTab: true } }
    const banner = async () => renderToStaticMarkup(await HomePageView()).match(/<section[^>]*aria-roledescription="carousel"[\s\S]*?<\/section>/)?.[0]
    try {
      fixtures.home.banners.slides[0] = slide
      const html = await banner()
      expect(html?.match(/<a /g)).toHaveLength(1)
      expect(html).toMatch(/<div class="lp-actions"><a [^>]*href="\/about\/"[^>]*target="_blank"[^>]*>[^]*?About us[^]*?<\/a><\/div>/)
      const hidden = { ...slide, quoteButtonTextHidden: true }
      fixtures.home.banners.slides[0] = hidden
      const noButton = await banner()
      expect(noButton).toContain('Banner title')
      expect(noButton).not.toContain('<a ')
    } finally {
      fixtures.home.banners.slides[0] = original
    }
  })

  it('keeps independent home cards through style resets and uses the selected media and original product link', async () => {
    const lineCards = { 'spicy-bar-production-line': { title: 'Custom line', button: 'Inspect line', imageId: 44 } }
    const titleStyle = writeStoredStyle({ size: 39, lineCards }, null, null)
    expect(titleStyle).toEqual({ lineCards })
    fixtures.home.productLines = { titleStyle }
    try {
      for (const columns of ['1', '2', '3', '4']) {
        fixtures.home.sections = [{ module: 'productLines', columns }]
        const html = renderToStaticMarkup(await HomePageView())
        expect(html).toContain('--catalog-columns:' + columns)
        expect(html).toContain('Custom line')
        expect(html).toContain('Inspect line')
        expect(html).toContain('custom.png')
        expect(html).toContain('alt="Custom machine"')
        const image = html.match(/<img [^>]*alt="Custom machine"[^>]*>/)?.[0]
        expect(image).toContain('width="800"')
        expect(image).toContain('height="600"')
        expect(image).toContain('width:100%;height:auto')
        expect(html).toMatch(/href="\/products\/spicy-bar-production-line\/?"/)
      }
      fixtures.home.productLines.buttonTextHidden = true
      expect(renderToStaticMarkup(await HomePageView())).not.toContain('Inspect line')
    } finally {
      fixtures.home.sections = undefined
      fixtures.home.productLines = undefined
    }
  })

  it('uses each machine checkbox even without a summary or photo, and hides an empty section', async () => {
    const cutter = fixtures.catalog[1].homeCard!
    const extra = {
      id: 3, slug: 'test-machine', category: 'standalone-machine', name: 'Test machine',
      homeCard: { featuredMachine: false, title: '', summary: '' }, listSummaryStyle: { size: 16 },
    }
    fixtures.catalog.push(extra)
    try {
      const render = async () => renderToStaticMarkup(await HomePageView())
      const original = await render()
      expect(original).toContain('Tornado cutter title')
      expect(original).not.toContain('/products/test-machine')
      cutter.featuredMachine = false
      expect(await render()).not.toContain('id="standalone-equipment"')
      extra.homeCard.featuredMachine = true
      const selected = await render()
      expect(selected).toContain('/products/test-machine')
      expect(selected).not.toContain('Tornado cutter title')
      expect(selected).toContain('id="lines"')
      cutter.featuredMachine = true
      expect(await render()).toContain('Tornado cutter title')
    } finally {
      cutter.featuredMachine = null
      fixtures.catalog.pop()
    }
  })

  it('renders machine column choices and links directly to the machine category', async () => {
    try {
      for (const columns of ['1', '2', '3', '4']) {
        fixtures.home.sections = [{ module: 'standalone', columns, mobileColumns: '2' }]
        const html = renderToStaticMarkup(await HomePageView())
        expect(html).toContain('--catalog-columns:' + columns + ';--catalog-mobile:2')
        expect(html).toMatch(/href="\/products\/?#standalone-machine"[^>]*>VIEW MORE/)
        expect(html).toContain('/products/tornado-cutting-machine')
      }
    } finally {
      fixtures.home.sections = undefined
    }
  })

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
