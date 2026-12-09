// 首页（技术方案 3.3、4.3）
import {
  ArrowRight,
  ClipboardList,
  Factory,
  Headset,
  Wrench,
} from 'lucide-react'
import type { Metadata } from 'next'
import { getImageProps } from 'next/image'
import Link from 'next/link'
import React from 'react'

import { CaseCard } from '@/components/CaseCard'
import { BannerCarousel } from '@/components/client/BannerCarousel'
import { ProductionGallery } from '@/components/client/ProductionGallery'
import { VideoEmbed } from '@/components/client/VideoEmbed'
import { blogPath, publicVersions, readBlog } from '@/lib/server/blogPublic'
import { whatsappLink } from '@/lib/whatsapp'
import { youtubeId } from '@/lib/youtube'
import { imageSrc, Img, mediaOf } from '@/components/Img'
import { linkHref, LinkTo } from '@/components/LinkTo'
import { backgroundProps, type BackgroundSpec, deviceClass, orderedSections, Section, SectionTitle } from '@/components/Section'
import { withDefaults } from '@/content/defineTexts'
import * as T from '@/content/texts'
import { HOME_SECTION_DEFAULT_BACKGROUND, HOME_SECTIONS } from '@/lib/constants'
import { getAboutPage, getHomeCases, getHomePage, getProducts, getSettings, getUiTexts, isDraft, isVisibleDoc } from '@/lib/data'
import { collectionDoc, globalDoc } from '@/lib/locate'
import { getLocator, locateGroup, type Locator, textStyleSheet } from '@/lib/locator'
import { buildMetadata } from '@/lib/seo'
import { productCategory } from '@/lib/productCategories'
import type { HomePage, Media, Product } from '@/payload-types'

const H = globalDoc('home-page')
const S = globalDoc('site-settings')
const U = globalDoc('ui-texts')

function BannerButtonLabel({ text }: { text: string }) {
  return <>{text.replace(/(?:\s*[→➜↗›»])+\s*$/u, '')}<ArrowRight size={16} aria-hidden /></>
}

const HERO = 'Food Processing Machinery Manufacturer'
const QUOTE = '/contact/#inquiry'

// Refresh the homepage guide list without coupling it to blog publishing internals.
export const revalidate = 300

const lineCopy = new Map([
  ['spicy-bar-production-line', { id: 'P001', title: 'Latiao / Spicy Snack Production Line', text: 'Explore line configurations for producing latiao and related spicy snacks.' }],
  ['3123', { id: 'P002', title: 'Fruit & Vegetable Processing Line', text: 'Compare line options for preparing fruits and vegetables according to your raw material and finished product.' }],
  ['123', { id: 'P003', title: 'Garlic Processing Line', text: 'Explore equipment configurations for preparing garlic for further processing or packing.' }],
  ['food-drying-production-line', { id: 'P004', title: 'Food Drying Production Line', text: 'Discuss a drying line for your material, target output, and desired final moisture.' }],
])

const factory = ['Factory Overview', 'Mechanical Processing', 'Welding and Fabrication', 'Equipment Assembly', 'Production Line Configuration', 'Factory Video']
const services = [
  { name: 'Pre-Dispatch Checks', text: 'Equipment inspection and functional testing before dispatch.', Icon: ClipboardList, media: 'Inspection photo' },
  { name: 'Installation and Training', text: 'Installation guidance and operator training according to project requirements.', Icon: Wrench, media: 'Equipment trial photo' },
  { name: 'Spare Parts and Support', text: 'Spare parts supply and technical support for equipment operation and maintenance.', Icon: Headset, media: 'Support video' },
]

function Sample({ id, label, video = false }: { id: string; label: string; video?: boolean }) {
  return <div className={video ? 'lp-home-sample lp-home-sample--video' : 'lp-home-sample'}>
    <Factory size={24} aria-hidden />
    <span>{id} · {label}</span>
    <small>SAMPLE – REPLACE WITH REAL PHOTO/VIDEO</small>
  </div>
}

async function getHomeGuides() {
  try {
    return publicVersions(await readBlog())
      .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') || b.id - a.id)
      .slice(0, 3)
  } catch (error) {
    console.error('Homepage could not load public guides', error instanceof Error ? error.name : 'storage error')
    return []
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const draft = await isDraft()
  const [settings, home] = await Promise.all([getSettings(draft), getHomePage(draft)])
  return buildMetadata({ settings, path: '/', pageName: settings.companyName || 'Home', seo: { ...home.seo, seoTitle: HERO + ' | Jetco Machinery', seoDescription: 'Jetco Machinery manufactures food processing lines and standalone equipment. Explore our production lines and request a configuration for your project.' }, isHome: true })
}

function bannerImageProps(media: Media, first: boolean, quality: number) {
  const src = imageSrc(media.url ?? '')
  const common = { alt: media.alt ?? '', loading: first ? 'eager' as const : 'lazy' as const, fetchPriority: first ? 'high' as const : undefined }
  // 旧素材缺少宽高时，由浏览器从原图取得实际比例。
  if (!media.width || !media.height) return { ...common, src, width: undefined, height: undefined, srcSet: undefined }
  return getImageProps({
    ...common, src, width: media.width, height: media.height, sizes: '100vw',
    quality, unoptimized: media.width < 768,
  }).props
}

// index 是后台列表里的序号（用于定位字段）；first 表示显示出来的第一张：它的标题用 h1，图片优先加载
function BannerSlide({ slide, index, position, ui, L, draft }: { slide: NonNullable<NonNullable<HomePage['banners']>['slides']>[number]; index: number; position: number; ui: Awaited<ReturnType<typeof getUiTexts>>; L: Locator; draft: boolean }) {
  const first = position === 0
  const desktop = mediaOf(slide.desktopImage) ?? mediaOf(slide.mobileImage)
  const mobile = mediaOf(slide.mobileImage) ?? desktop
  const product = isVisibleDoc<Product>(slide.product, draft) ? slide.product : null
  const path = `banners.slides.${index}`
  // 勾选了“隐藏”的不显示；没填时用界面文案里的默认值
  const kicker = slide.kickerHidden ? '' : slide.kicker || ui.banner.kickerDefault
  const quoteText = slide.quoteButtonTextHidden ? '' : slide.quoteButtonText || ui.banner.quoteButton
  const productText = !slide.productButtonTextHidden ? slide.productButtonText || (product ? ui.banner.productButton : ui.productList.viewDetails) : ''
  const desk = desktop ? bannerImageProps(desktop, first, 85) : null
  const mob = mobile && mobile !== desktop ? bannerImageProps(mobile, first, 75) : null
  // 第 3 点：整张图可以设链接；第 4 点：遮罩深浅（0–90%，默认 50%）
  const link = linkHref(slide.link, draft)
  const overlay = typeof slide.overlay === 'number' ? Math.min(90, Math.max(0, slide.overlay)) / 100 : 0.5
  return (
    <>
      {desk ? (
        <div className="lp-banner-slide lp-home-v2-hero" style={{ '--overlay': overlay } as React.CSSProperties} {...L(H, `${path}.desktopImage`)}>
          <picture>
            {mob ? <source media="(max-width: 767px)" sizes="100vw" srcSet={mob.srcSet || mob.src} width={mob.width} height={mob.height} /> : null}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            <img {...desk} />
          </picture>
          {link ? <LinkTo link={link} className="lp-banner-link" label={slide.title} /> : null}
        </div>
      ) : <div className="lp-banner-slide lp-home-v2-hero"><Sample id={'H0' + (position + 1)} label="Banner photo" /></div>}
      <div className="lp-banner-copy">
        {kicker ? (
          <div className="lp-kicker" {...L(H, `${path}.kicker`)}>
            {kicker}
          </div>
        ) : null}
        {first ? <h1 {...L(H, `${path}.title`)}>{HERO}</h1> : <h2 className="lp-h1" {...L(H, `${path}.title`)}>{slide.title}</h2>}
        {first ? <p>Jetco Machinery designs and manufactures food processing lines and standalone equipment. Tell us what you process, what you want to produce, and your target output.</p> :
          slide.subtitle ? <p>{slide.subtitle}</p> : null}
        {first ? (
          <div className="lp-actions">
            <Link href={QUOTE} className="lp-action"><BannerButtonLabel text="Request a Quote" /></Link>
            <Link href="/products/" className="lp-outline"><BannerButtonLabel text="Explore Equipment" /></Link>
          </div>
        ) : quoteText || productText ? (
          <div className="lp-actions">
            {productText ? (
              <LinkTo link={linkHref(slide.productLink, draft) ?? { href: product ? `/products/${product.slug}/` : '/products/', newTab: false }} className="lp-action" attrs={L(H, `${path}.productButtonText`)}>
                <BannerButtonLabel text={productText} />
              </LinkTo>
            ) : null}
            {quoteText ? (
              <LinkTo link={linkHref(slide.quoteLink, draft) ?? { href: product ? `/contact/?product=${encodeURIComponent(product.slug)}` : '/contact/', newTab: false }} className={productText ? 'lp-outline' : 'lp-action'} attrs={L(H, `${path}.quoteButtonText`)}>
                <BannerButtonLabel text={quoteText} />
              </LinkTo>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  )
}

export default async function HomePageView() {
  const draft = await isDraft()
  const [home, aboutPage, settings, ui, L, catalog, featuredCases, guides] = await Promise.all([
    getHomePage(draft), getAboutPage(draft), getSettings(draft), getUiTexts(draft), getLocator(),
    getProducts(draft), getHomeCases(draft), getHomeGuides(),
  ])
  const featuredLines = catalog.flatMap((product) => {
    const copy = lineCopy.get(product.slug)
    return copy && productCategory(product.category).value === 'production-lines'
      ? [{ product, copy }] : []
  })
  const machines = catalog.filter((product) =>
    productCategory(product.category).value === 'standalone-machine' && product.slug === 'tornado-cutting-machine',
  )
  // The existing homepage opt-in is the editorial approval for the homepage.
  const homeCases = featuredCases.filter((item) => /\p{L}/u.test(item.title) && /\p{L}/u.test(item.summary ?? ''))
  const textStyles = textStyleSheet(H, home)
  const productStyles = [...featuredLines.map(({ product }) => product), ...machines].map((product) => textStyleSheet(collectionDoc('products', product.id), product))
  const caseStyles = homeCases.map((item) => textStyleSheet(collectionDoc('cases', item.id), item))
  const stats = withDefaults(T.HOME_STATS_TEXTS, home.companyStats)
  const lines = withDefaults(T.HOME_LINES_TEXTS, home.productLines)
  const cases = withDefaults(T.HOME_CASES_TEXTS, home.featuredCases)
  const videoTexts = { playAria: ui.common.playVideo, videoError: ui.common.videoError, watchOnYouTube: ui.common.watchOnYouTube, contactUs: ui.common.contactUs, opensNewTab: ui.common.opensNewTab }
  const sections = orderedSections(home.sections, HOME_SECTIONS, HOME_SECTION_DEFAULT_BACKGROUND)
  const bg = (module: (typeof HOME_SECTIONS)[number]['value']): BackgroundSpec =>
    sections.find((section) => section.module === module)?.background ?? { value: HOME_SECTION_DEFAULT_BACKGROUND[module] }
  const bannerSlides = (home.banners?.slides ?? []).map((slide, index) => ({ slide, index }))
    .filter(({ slide }) => slide.enabled !== false && slide.title && slide.title !== 'Your Trusted Partner in Food Processing Machinery').slice(0, 3)
  if (!bannerSlides.length) bannerSlides.push({ slide: { title: HERO }, index: 0 })

  // Existing homepage gallery fields power the factory and quality media slots.
  const gallery = home.factoryGallery?.items ?? []
  const renderMedia = (id: string, label: string, video = false) => {
    const index = gallery.findIndex((item) => mediaOf(item.image)?.filename?.toUpperCase().startsWith(id + '-'))
    const item = gallery[index]
    const image = mediaOf(item?.image) ?? (id === 'F01' ? mediaOf(home.aboutIntro?.image) ?? mediaOf(aboutPage.intro?.image) : null)
    const videoId = video ? youtubeId(linkHref(item?.link, draft)?.href) : null
    const attrs = index >= 0 ? L(H, 'factoryGallery.items.' + index + '.image') : L(H, 'aboutIntro.image')
    if (videoId) return <VideoEmbed videoId={videoId} title={label}
      cover={image?.url ? { url: image.url, alt: image.alt ?? '' } : null}
      texts={{ ...videoTexts, playAria: videoTexts.playAria.replace('{videoTitle}', label) }} attrs={attrs} />
    return image && !video
      ? <Img media={image} ratio="4/3" defaultFit="cover" sizes="(max-width: 767px) 92vw, 400px" attrs={attrs} />
      : <Sample id={id} label={label} video={video} />
  }

  const render = (module: (typeof HOME_SECTIONS)[number]['value'], background: BackgroundSpec): React.ReactNode => {
    switch (module) {
      case 'banners': {
        if (!bannerSlides.length) return null
        return (
          <BannerCarousel
            key={module}
            className={deviceClass(background)}
            texts={ui.banner}
            locate={locateGroup(L, U, 'banner', T.UI_BANNER)}
            slides={bannerSlides.map(({ slide, index }, position) => (
              <BannerSlide key={index} slide={slide} index={index} position={position} ui={ui} L={L} draft={draft} />
            ))}
          />
        )
      }
      case 'services':
        return (
          <Section key={module} id="services" background={background} className="lp-home-services">
            <SectionTitle title={{ text: 'Quality Checks and After-Sales Support' }}
              subtitle={{ text: 'We check equipment during assembly and test key functions before dispatch. Installation guidance, operator training, and spare parts support are available according to the project scope.' }} />
            <ul className="lp-store-service-grid lp-home-support">
              {services.map(({ name, text, Icon, media }, index) => (
                <li key={name}><Icon aria-hidden /><div><h3>{name}</h3><p>{text}</p>
                  {renderMedia('Q0' + (index + 1), media, index === 2)}
                </div></li>
              ))}
            </ul>
          </Section>
        )
      case 'companyStats': {
        const list = (home.companyStats?.stats ?? []).map((s, index) => ({ s, index })).filter(({ s }) => s.value && s.label)
        const companyName = home.companyStats?.companyNameHidden ? '' : home.companyStats?.companyName?.trim() || settings.companyName
        if (!list.length && !companyName && !stats.supplierLabel) return null
        const bg = backgroundProps(background, 'lp-bg-blue')
        return (
          <div key={module} className={`lp-store-company ${bg.className}`} style={bg.style}>
            {companyName || stats.supplierLabel ? (
              <div className="lp-store-brandline">
                {stats.supplierLabel ? <span {...L(H, 'companyStats.supplierLabel')}>{stats.supplierLabel}</span> : null}
                {companyName ? <strong {...L(S, 'companyName')} {...L(H, 'companyStats.companyName')}>{companyName}</strong> : null}
              </div>
            ) : null}
            {list.length ? (
              <ul className="lp-store-stats">
                {list.map(({ s, index }) => (
                  <li key={index}>
                    <strong {...L(H, `companyStats.stats.${index}.value`)}>{s.value}</strong>
                    <span {...L(H, `companyStats.stats.${index}.label`)}>{s.label}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        )
      }
      case 'aboutIntro':
        return (
          <Section key={module} id="company" background={background} className="lp-store-about lp-home-story">
            <div className="lp-home-story-copy has-image">
              <aside><h2>Inside Our Factory</h2></aside>
              <div className="lp-store-about-copy">
                <p>Our team handles mechanical design, fabrication, welding, and assembly. See how we build equipment and configure production lines for different processing needs.</p>
                <Link href="/about/" className="lp-store-blue-button">About Jetco Machinery</Link>
              </div>
            </div>
            <div className="lp-store-factory-grid">
              {factory.map((label, index) => (
                <div key={label}>{renderMedia('F0' + (index + 1), label, index === 5)}<h3>{label}</h3></div>
              ))}
            </div>
          </Section>
        )
      case 'productLines': {
        const products = featuredLines
        if (!products.length) return null
        return (
          <Section key={module} id="lines" background={background} className="lp-home-production">
            <ProductionGallery title={<SectionTitle title={{ text: 'Food Processing Lines', attrs: L(H, 'productLines.title') }} subtitle={{ text: 'Explore four production lines and see which equipment fits your raw material, process, and production goals.', attrs: L(H, 'productLines.subtitle') }} />} labels={{ prev: ui.banner.prev, next: ui.banner.next }} items={products.map(({ product, copy }) => {
              const doc = collectionDoc('products', product.id)
              const href = `/products/${product.slug}/`
              return (
                <article key={product.id} className="lp-production-slide">
                  {mediaOf(product.listImage) ? (
                    <LinkTo link={{ href, newTab: false }} className="lp-production-image" label={copy.title}>
                      <Img media={product.listImage} ratio="4/3" defaultFit="cover" sizes="(max-width: 767px) 90vw, 80vw" attrs={L(doc, 'listImage')} />
                    </LinkTo>
                  ) : <Sample label={copy.title} id={copy.id} />}
                  <div className="lp-production-caption">
                    <h3 {...L(doc, 'name')}><Link href={href}>{copy.title}</Link></h3>
                    <p>{copy.text}</p>
                    {lines.buttonText ? <Link className="lp-link" href={href} {...L(H, 'productLines.buttonText')}>{lines.buttonText}</Link> : null}
                  </div>
                </article>
              )
            })} />
          </Section>
        )
      }
      case 'featuredCases': {
        const list = homeCases
        if (!list.length) return null
        return (
          <Section key={module} id="cases" background={background} className={`lp-home-cases${list.length === 1 ? ' lp-home-cases--single' : ''}`}>
            <div className="lp-home-cases-heading">
              <SectionTitle
                kicker={{ text: cases.kicker, attrs: L(H, 'featuredCases.kicker') }}
                title={{ text: 'Customer Projects', attrs: L(H, 'featuredCases.title') }}
                subtitle={{ text: 'See how customers configured equipment for their raw materials, site conditions, and production requirements.', attrs: L(H, 'featuredCases.subtitle') }}
              />
              {cases.allButton ? (
                <LinkTo link={linkHref(home.featuredCases?.allLink, draft) ?? { href: '/case-studies/', newTab: false }} className="lp-link lp-home-cases-all" attrs={L(H, 'featuredCases.allButton')}>
                  {cases.allButton}
                </LinkTo>
              ) : null}
            </div>
            <div className="lp-grid3">
              {list.map((item) => (
                <CaseCard
                  key={item.id}
                  item={item}
                  L={L}
                  buttonText={cases.cardButton}
                  buttonAttrs={L(H, 'featuredCases.cardButton')}
                  ratio="16/9"
                  sizes={list.length === 1 ? '(max-width: 620px) 92vw, 560px' : '(max-width: 620px) 92vw, (max-width: 800px) 560px, (max-width: 1200px) 45vw, 470px'}
                  variant="featured"
                  mediaFallback={<Sample id={'C-' + item.id} label="Project cover" video />}
                  labels={{ country: ui.caseList.countryLabel, equipment: ui.caseList.equipmentLabel }}
                  photosLabel={{ text: ui.caseDetail.photos || 'Project Photos', attrs: L(U, 'caseDetail.photos') }}
                  zoomLabel={ui.common.clickToEnlarge}
                  videoTexts={videoTexts}
                  draft={draft}
                />
              ))}
            </div>
          </Section>
        )
      }
      default:
        return null
    }
  }

  const quoteWhatsapp = settings.whatsapp?.replace(/\D/g, '') ? whatsappLink(settings.whatsapp) : null
  return (
    <div className="lp-home lp-home-v2" data-home-topbar={home.showTopBar ? 'show' : 'hide'}>
      {textStyles}
      {productStyles}
      {caseStyles}
      {render('banners', { value: 'default' })}
      {render('productLines', bg('productLines'))}
      {machines.length ? (
        <Section id="standalone-equipment">
          <SectionTitle title={{ text: 'Standalone Food Processing Equipment' }}
            subtitle={{ text: 'Looking for a machine for one processing step? Explore our standalone equipment and tell us the raw material and cut you need.' }} />
          <div className="lp-grid3">
            {machines.map((machine) => {
              const href = '/products/' + machine.slug + '/'
              const doc = collectionDoc('products', machine.id)
              return <article key={machine.id} className="lp-product">
                <Link href={href} tabIndex={-1} aria-hidden="true">
                  {mediaOf(machine.listImage) ? <Img media={machine.listImage} ratio="4/3" defaultFit="contain"
                    sizes="(max-width: 767px) 92vw, 450px" attrs={L(doc, 'listImage')} /> :
                    <Sample id="P005" label={machine.name} />}
                </Link>
                <div className="lp-product-body">
                  <h3><Link href={href} {...L(doc, 'name')}>{machine.name}</Link></h3>
                  {machine.listSummary ? <p {...L(doc, 'listSummary')}>{machine.listSummary}</p> : null}
                  <Link className="lp-link" href={href}>{ui.productList.viewDetails}</Link>
                </div>
              </article>
            })}
          </div>
        </Section>
      ) : null}
      {render('companyStats', bg('companyStats'))}
      {render('aboutIntro', bg('aboutIntro'))}
      {render('services', bg('services'))}
      {render('featuredCases', bg('featuredCases'))}
      {guides.length ? (
        <Section id="guides">
          <SectionTitle title={{ text: 'Food Processing Guides' }}
            subtitle={{ text: 'Read practical guides on choosing equipment, planning a production line, and preparing a project brief.' }} />
          <div className="lp-grid3">
            {guides.map((post) => (
              <article key={post.id} className="lp-product">
                <div className="lp-product-body"><h3><Link href={blogPath(post.slug)}>{post.title}</Link></h3></div>
              </article>
            ))}
          </div>
          <Link href="/blog/" className="lp-link">View All Guides</Link>
        </Section>
      ) : null}
      <section id="quote" className="lp-contact-band lp-home-quote">
        <div>
          <h2>Tell Us About Your Project</h2>
          <p>Share your raw material, desired finished product, target output, and installation country so we can recommend a suitable configuration.</p>
        </div>
        <div className="lp-actions">
          <Link href={QUOTE} className="lp-action">Request a Quote</Link>
          {quoteWhatsapp ? <Link href={quoteWhatsapp} className="lp-outline" {...L(S, 'whatsapp')}>Chat on WhatsApp</Link> : null}
        </div>
      </section>
    </div>
  )
}
