import { ArrowRight, ClipboardList, Award, Factory, Globe, Headset, Package, Settings, ShieldCheck, Truck, Users, Wrench, Zap } from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { CaseCard } from '@/components/CaseCard'
import { BannerCarousel } from '@/components/client/BannerCarousel'
import { ProductionGallery } from '@/components/client/ProductionGallery'
import { VideoEmbed } from '@/components/client/VideoEmbed'
import { Img, mediaOf } from '@/components/Img'
import { linkHref, LinkTo } from '@/components/LinkTo'
import { backgroundProps, deviceClass, orderedSections, Section, SectionTitle } from '@/components/Section'
import { withDefaults } from '@/content/defineTexts'
import {
  HOME_CASES, HOME_FACTORY, HOME_GUIDES, HOME_HERO, HOME_INQUIRY, HOME_LINES, HOME_MACHINES,
  HOME_MEDIA, HOME_PRODUCT_COPY, HOME_SEO, HOME_SERVICES, HOME_PHOTOS, HOME_DEFAULTS, HERO_PHOTOS,
} from '@/content/homepage'
import * as T from '@/content/texts'
import { HOME_SECTION_DEFAULT_BACKGROUND, HOME_SECTIONS } from '@/lib/constants'
import { getHomeCases, getHomePage, getProducts, getSettings, getUiTexts, isDraft } from '@/lib/data'
import { collectionDoc, globalDoc } from '@/lib/locate'
import { getLocator, locateGroup, type Locator, textStyleSheet } from '@/lib/locator'
import { getPayloadClient } from '@/lib/payload'
import { productCategory } from '@/lib/productCategories'
import { buildMetadata } from '@/lib/seo'
import { blogPath, getPublicBlogPosts } from '@/lib/server/blogPublic'
import { whatsappLink } from '@/lib/whatsapp'
import { bannerImages, versionedImage } from '@/lib/bannerImages'
import { youtubeId } from '@/lib/youtube'
import type { HomePage, Media, Product } from '@/payload-types'

const H = globalDoc('home-page')
const S = globalDoc('site-settings')
const U = globalDoc('ui-texts')
const QUOTE = '/contact/#inquiry'
const icons = { factory: Factory, settings: Settings, 'clipboard-list': ClipboardList, wrench: Wrench, package: Package, headset: Headset, truck: Truck, globe: Globe, 'shield-check': ShieldCheck, award: Award, users: Users, zap: Zap }
type Asset = { status?: string | null; image?: Media | number | null; alt?: string | null; videoUrl?: string | null }
type Slide = NonNullable<NonNullable<HomePage['banners']>['slides']>[number]

// Refresh the homepage guide list without coupling it to blog publishing internals.
export const revalidate = 300

function copy(value: string | null | undefined, fallback: string, previous?: string) {
  const text = value?.trim()
  return text && text !== previous ? text : fallback
}

function ButtonLabel({ text }: { text: string }) {
  return <>{text.replace(/(?:\s*[→➜↗›»])+\s*$/u, '')}<ArrowRight size={16} aria-hidden /></>
}

function DefaultPhoto({ photo, wide, first = false }: {
  photo: keyof typeof HOME_PHOTOS; wide: boolean; first?: boolean
}) {
  return <figure className={`lp-home-sample${wide ? ' lp-home-sample--video' : ''}`} data-photo={photo}>
    <Image src={`/home-photos/${photo}.webp`} alt={HOME_PHOTOS[photo]}
      width={1200} height={wide ? 675 : 900} unoptimized
      loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} />
  </figure>
}

async function getHomeGuides() {
  try {
    return (await getPublicBlogPosts(await getPayloadClient(), {}, 3)).docs
  } catch (error) {
    console.error('Homepage could not load public guides', error instanceof Error ? error.name : 'storage error')
    return []
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const draft = await isDraft()
  const [settings, home] = await Promise.all([getSettings(draft), getHomePage(draft)])
  const metadata = buildMetadata({
    settings, path: '/', pageName: settings.companyName || 'Home', isHome: true,
    seo: {
      ...home.seo,
      seoTitle: copy(home.seo?.seoTitle, HOME_SEO.title, 'Food Processing Machinery Manufacturer | Jetco Machinery'),
      seoDescription: copy(home.seo?.seoDescription, HOME_SEO.description, 'Jetco Machinery manufactures food processing lines and standalone equipment. Explore our production lines and request a configuration for your project.'),
    },
  })
  const og = mediaOf(home.seo?.ogImage)
  if (!og?.url && !settings.defaultOgImage?.url) {
    const fallback = { url: '/home-photos/factory.webp', width: 1920, height: 1000, alt: HOME_PHOTOS.factory }
    return { ...metadata, openGraph: { ...metadata.openGraph, images: [fallback] }, twitter: { ...metadata.twitter, card: 'summary_large_image', images: [fallback.url] } }
  }
  return metadata
}

function BannerSlide({ slide, index, position, L, draft }: { slide: Slide; index: number; position: number; L: Locator; draft: boolean }) {
  const first = position === 0
  const { desktop, mobile } = bannerImages(slide)
  const path = 'banners.slides.' + index
  const heading = copy(slide.title, HOME_HERO.title, 'Engineering Smarter Solutions for Food Processing')
  const title = heading === 'Food Processing Machinery Manufacturer' ? HOME_HERO.title
    : heading === 'Your Trusted Partner in Food Processing Machinery' ? 'Plan a Line for Your Raw Material'
    : heading
  const subtitle = copy(slide.subtitle, first ? HOME_HERO.subtitle : '')
  const description = copy(slide.description, first ? HOME_HERO.description : '')
  const legacy = !slide.link?.type || slide.link.type === 'default'
  const useProduct = legacy && slide.quoteButtonTextHidden && !slide.productButtonTextHidden
  const button = useProduct ? copy(slide.productButtonText, HOME_HERO.products)
    : slide.quoteButtonTextHidden ? '' : copy(slide.quoteButtonText, legacy ? HOME_HERO.quote : 'Learn More')
  const overlay = typeof slide.overlay === 'number' ? Math.min(90, Math.max(0, slide.overlay)) / 100 : 0.5
  const product = !first && typeof slide.product === 'object' && slide.product && (draft || slide.product._status === 'published') ? slide.product : null
  const target = legacy ? (useProduct ? slide.productLink : slide.quoteLink) : slide.link
  const link = target?.type && target.type !== 'default' ? linkHref(target, draft)
    : !button ? null : {
        href: useProduct
          ? product ? `/products/${product.slug}/` : '/products/#production-lines'
          : product ? `/contact/?product=${encodeURIComponent(product.slug)}#inquiry` : QUOTE,
        newTab: false,
      }
  return <>
    <div className="lp-banner-slide lp-home-v2-hero" style={{ '--overlay': overlay } as React.CSSProperties} {...L(H, path + '.desktopImage')}>
      {desktop?.url ? <picture>
        {mobile?.url && mobile !== desktop ? <source media="(max-width: 767px)" srcSet={mobile.url} /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={desktop.url} alt={desktop.alt ?? ''} width={desktop.width ?? undefined} height={desktop.height ?? undefined}
          loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} />
      </picture> : <DefaultPhoto photo={HERO_PHOTOS[position % HERO_PHOTOS.length]} wide first={first} />}
    </div>
    {link ? <LinkTo link={link} className="lp-banner-link" label={button ? `${title} — ${button}` : title} /> : null}
    <div className="lp-banner-copy">
      {slide.kicker && !slide.kickerHidden ? <div className="lp-kicker" {...L(H, path + '.kicker')}>{slide.kicker}</div> : null}
      {first ? <h1 {...L(H, path + '.title')}>{title}</h1> : <h2 className="lp-h1" {...L(H, path + '.title')}>{title}</h2>}
      {subtitle ? <p {...L(H, path + '.subtitle')}>{subtitle}</p> : null}
      {description ? <p {...L(H, path + '.description')}>{description}</p> : null}
      {link && button ? <div className="lp-actions">
        <span className="lp-action" {...L(H, path + '.quoteButtonText')}><ButtonLabel text={button} /></span>
      </div> : null}
    </div>
  </>
}

export default async function HomePageView() {
  const draft = await isDraft()
  const [home, settings, ui, L, catalog, featuredCases, guides] = await Promise.all([
    getHomePage(draft), getSettings(draft), getUiTexts(draft), getLocator(),
    getProducts(draft), getHomeCases(draft), getHomeGuides(),
  ])
  const featuredLines = catalog.filter((product) => HOME_PRODUCT_COPY.has(product.slug) && productCategory(product.category).value === 'production-lines')
  const machines = catalog.filter((product) => productCategory(product.category).value === 'standalone-machine' &&
    (product.slug === 'tornado-cutting-machine' || product.homeCard?.featuredMachine))
  const homeCases = featuredCases.filter((item) => /\p{L}/u.test(item.title) && /\p{L}/u.test(item.summary ?? ''))
  const stats = withDefaults(T.HOME_STATS_TEXTS, home.companyStats)
  const supplierLabel = ['Food Processing Machinery Supplier', 'Food Processing Machinery Manufacturer', 'Professional Food Machinery Manufacturer'].includes(stats.supplierLabel ?? '')
    ? 'Equipment Design and Assembly' : stats.supplierLabel
  const numbers = (home.companyStats?.stats ?? []).flatMap((row, index) =>
    row.value && row.label && row.source?.trim() ? [{ row, index }] : [])
  const companyName = home.companyStats?.companyNameHidden ? '' : home.companyStats?.companyName?.trim() || settings.companyName
  const sections = orderedSections(home.sections, HOME_SECTIONS, HOME_SECTION_DEFAULT_BACKGROUND)
  const bg = (module: (typeof HOME_SECTIONS)[number]['value']) =>
    sections.find((section) => section.module === module)?.background ?? { value: HOME_SECTION_DEFAULT_BACKGROUND[module] }
  const configuredSlides = home.banners?.slides ?? []
  const bannerSlides = configuredSlides.flatMap((slide, index) =>
    slide.enabled !== false ? [{ slide, index }] : [])
  if (!configuredSlides.length) bannerSlides.push({ slide: { title: HOME_HERO.title }, index: 0 })

  const videoTexts = { playAria: ui.common.playVideo, videoError: ui.common.videoError, watchOnYouTube: ui.common.watchOnYouTube,
    contactUs: ui.common.contactUs, opensNewTab: ui.common.opensNewTab }
  function asset(config: Asset | undefined | null, image: keyof typeof HOME_DEFAULTS, label: string, field: Parameters<Locator>[0], path: string, video = false): ReactNode {
    const media = config?.status === 'approved' ? versionedImage(config.image) : null
    const videoId = video && config?.status === 'approved' ? youtubeId(config.videoUrl) : null
    const attrs = L(field, path + '.image')
    if (videoId) return <VideoEmbed videoId={videoId} title={label} attrs={L(field, path + '.videoUrl')}
      cover={media?.url ? { url: media.url, alt: config?.alt || media.alt || label } : null}
      texts={{ ...videoTexts, playAria: videoTexts.playAria.replace('{videoTitle}', label) }} />
    if (media) return <Img media={{ ...media, alt: config?.alt || media.alt }} ratio={video || image === 'project' ? '16/9' : '4/3'} defaultFit="contain"
      sizes="(max-width: 767px) 92vw, (max-width: 1200px) 55vw, 960px" attrs={attrs} />
    return <div {...attrs}><DefaultPhoto photo={HOME_DEFAULTS[image]} wide={video || image === 'project'} /></div>
  }
  function productCard(product: Product, line = false) {
    const fallback = HOME_PRODUCT_COPY.get(product.slug)
    const doc = collectionDoc('products', product.id)
    const href = `/products/${product.slug}/`
    const card = product.homeCard
    const title = copy(card?.title, fallback?.title ?? product.name)
    const buttonLabel = line ? copy(home.productLines?.buttonText, HOME_LINES.button, T.HOME_LINES_TEXTS.buttonText[1]) : ui.productList.viewDetails
    const summary = copy(card?.summary, fallback?.summary ?? product.listSummary ?? '')
    const process = copy(card?.process, fallback?.process ?? '')
    const application = copy(card?.application, fallback?.application ?? '')
    return <article key={product.id} className={line ? 'lp-production-slide' : 'lp-product'}>
      <Link href={href} className={line ? 'lp-production-image' : undefined} tabIndex={-1} aria-hidden="true">
        {asset(card?.asset, fallback?.image ?? 'cutter', title, doc, 'homeCard.asset')}
      </Link>
      <div className={line ? 'lp-production-caption' : 'lp-product-body'}>
        <h3 {...L(doc, 'homeCard.title')}><Link href={href}>{title}</Link></h3>
        {summary ? <p {...L(doc, 'homeCard.summary')}>{summary}</p> : null}
        {process ? <p {...L(doc, 'homeCard.process')}><strong>{line ? 'Process:' : 'Function:'}</strong> {process}</p> : null}
        {application ? <p {...L(doc, 'homeCard.application')}><strong>Applications:</strong> {application}</p> : null}
        {home.productLines?.buttonTextHidden && line ? null :
          <Link className="lp-link" href={href} aria-label={buttonLabel + ' — ' + title} {...L(H, 'productLines.buttonText')}>
            {buttonLabel}
          </Link>}
      </div>
    </article>
  }
  const caseText = withDefaults(T.HOME_CASES_TEXTS, home.featuredCases)
  const useServices = home.services?.items?.some((item) => item.description?.trim() || HOME_SERVICES.some((entry) => entry.name === item.name))
  const services = useServices ? home.services?.items ?? [] : HOME_SERVICES
  const quoteWhatsapp = settings.whatsapp?.replace(/\D/g, '') ? whatsappLink(settings.whatsapp) : null
  const statsBg = backgroundProps(bg('companyStats'), 'lp-bg-blue')
  return (
    <div className="lp-home lp-home-v2" data-home-topbar={home.showTopBar ? 'show' : 'hide'}>
      {textStyleSheet(H, home)}
      {homeCases.map((item) => textStyleSheet(collectionDoc('cases', item.id), item))}
      {sections.some((section) => section.module === 'banners') && bannerSlides.length > 0 ? (
        <BannerCarousel className={deviceClass(bg('banners'))} texts={ui.banner}
          locate={locateGroup(L, U, 'banner', T.UI_BANNER)}
          slides={bannerSlides.map(({ slide, index }, position) =>
            <BannerSlide key={index} slide={slide} index={index} position={position} L={L} draft={draft} />)} />
      ) : <h1 className="sr-only">{HOME_HERO.title}</h1>}
      {featuredLines.length ? <Section id="lines" background={bg('productLines')} className="lp-home-production">
        <ProductionGallery title={<SectionTitle
          title={{ text: home.productLines?.titleHidden ? '' : copy(home.productLines?.title, HOME_LINES.title, T.HOME_LINES_TEXTS.title[1]), attrs: L(H, 'productLines.title') }}
          subtitle={{ text: home.productLines?.subtitleHidden ? '' : copy(home.productLines?.subtitle, HOME_LINES.subtitle, T.HOME_LINES_TEXTS.subtitle[1]), attrs: L(H, 'productLines.subtitle') }} />}
          labels={{ prev: ui.banner.prev, next: ui.banner.next }} items={featuredLines.map((product) => productCard(product, true))} />
      </Section> : null}
      {machines.length ? <Section id="standalone-equipment">
        <SectionTitle title={{ text: copy(home.standalone?.title, HOME_MACHINES.title), attrs: L(H, 'standalone.title') }}
          subtitle={{ text: copy(home.standalone?.subtitle, HOME_MACHINES.subtitle), attrs: L(H, 'standalone.subtitle') }} />
        <div className="lp-grid3">{machines.map((product) => productCard(product))}</div>
      </Section> : null}
      {companyName || supplierLabel || numbers.length ? <div id="company-stats" className={`lp-store-company ${statsBg.className}`} style={statsBg.style}>
        <div className="lp-store-brandline">
          {supplierLabel ? <span {...L(H, 'companyStats.supplierLabel')}>{supplierLabel}</span> : null}
          {companyName ? <strong {...L(H, 'companyStats.companyName')}>{companyName}</strong> : null}
        </div>
        {numbers.length ? <ul className="lp-store-stats">{numbers.map(({ row, index }) => <li key={index}>
          <strong {...L(H, `companyStats.stats.${index}.value`)}>{row.value}</strong>
          <span {...L(H, `companyStats.stats.${index}.label`)}>{row.label}</span>
        </li>)}</ul> : null}
      </div> : null}
      <Section id="company" background={bg('aboutIntro')} className="lp-store-about lp-home-story">
        <div className="lp-home-story-copy has-image">
          <aside>{!home.aboutIntro?.titleHidden ? <h2 {...L(H, 'aboutIntro.title')}>{copy(home.aboutIntro?.title, HOME_FACTORY.title, T.HOME_ABOUT_TEXTS.title[1])}</h2> : null}</aside>
          <div className="lp-store-about-copy">
            <p {...L(H, 'aboutIntro.summary')}>{copy(home.aboutIntro?.summary, HOME_FACTORY.summary)}</p>
            {!home.aboutIntro?.buttonTextHidden ? <LinkTo link={linkHref(home.aboutIntro?.buttonLink, draft) ?? { href: '/about/', newTab: false }}
              className="lp-store-blue-button" attrs={L(H, 'aboutIntro.buttonText')}>
              {copy(home.aboutIntro?.buttonText, HOME_FACTORY.button, T.HOME_ABOUT_TEXTS.buttonText[1])}
            </LinkTo> : null}
          </div>
        </div>
        <div className="lp-store-factory-grid">
          {HOME_MEDIA.slice(0, 6).map(({ key, title, video }) => <div key={key}>
            {asset(home[key], key, title, H, key, video)}
            <h3>{home[key]?.status === 'approved' && (mediaOf(home[key]?.image)?.url || (video && youtubeId(home[key]?.videoUrl)))
              ? title : HOME_PHOTOS[HOME_DEFAULTS[key]]}</h3>
          </div>)}
        </div>
      </Section>
      <Section id="services" background={bg('services')} className="lp-home-services">
        <SectionTitle title={{ text: home.services?.titleHidden ? '' : copy(home.services?.title, 'Equipment Testing and After-Sales Support', T.HOME_SERVICES_TEXTS.title[1]), attrs: L(H, 'services.title') }}
          subtitle={{ text: copy(home.services?.subtitle, 'Discuss material trials, installation and maintenance needs before you choose a configuration.'), attrs: L(H, 'services.subtitle') }} />
        <ul className="lp-store-service-grid lp-home-support">{services.map((item, index) => {
          const Icon = item.icon ? icons[item.icon] ?? Factory : Factory
          const original = HOME_SERVICES.find((entry) => entry.name === item.name)
          const slot = HOME_SERVICES[index]
          const source = original ?? (slot?.icon === item.icon && !services.some((row) => row.name === slot?.name) ? slot : undefined)
          const media = source && 'asset' in source ? HOME_MEDIA.find((entry) => entry.key === source.asset) : null
          return <li key={index}><Icon aria-hidden /><div>
            <h3 {...L(H, `services.items.${index}.name`)}>{item.name}</h3>
            <p {...L(H, `services.items.${index}.description`)}>{copy(item.description, original?.description ?? '')}</p>
            {media ? asset(home[media.key], media.key, media.title, H, media.key, media.video) : null}
          </div></li>
        })}</ul>
      </Section>
      <Section id="cases" background={bg('featuredCases')} className={`lp-home-cases${homeCases.length === 1 ? ' lp-home-cases--single' : ''}`}>
        <div className="lp-home-cases-heading">
          <SectionTitle kicker={{ text: caseText.kicker, attrs: L(H, 'featuredCases.kicker') }}
            title={{ text: home.featuredCases?.titleHidden ? '' : copy(home.featuredCases?.title, HOME_CASES.title, T.HOME_CASES_TEXTS.title[1]), attrs: L(H, 'featuredCases.title') }}
            subtitle={{ text: copy(home.featuredCases?.subtitle, HOME_CASES.subtitle), attrs: L(H, 'featuredCases.subtitle') }} />
          {caseText.allButton ? <LinkTo link={linkHref(home.featuredCases?.allLink, draft) ?? { href: '/case-studies/', newTab: false }}
            className="lp-link lp-home-cases-all" attrs={L(H, 'featuredCases.allButton')}>{caseText.allButton}</LinkTo> : null}
        </div>
        {homeCases.length ? <div className="lp-grid3">{homeCases.map((item) => {
          const doc = collectionDoc('cases', item.id)
          const hasVideo = Boolean(youtubeId(item.homeAsset?.videoUrl))
          return <CaseCard key={item.id} item={item} L={L} buttonText={caseText.cardButton} buttonAttrs={L(H, 'featuredCases.cardButton')}
            ratio="16/9" variant="featured" mediaOverride={asset(item.homeAsset, 'project', item.title, doc, 'homeAsset', hasVideo)}
            labels={{ country: ui.caseList.countryLabel, equipment: ui.caseList.equipmentLabel }} draft={draft} />
        })}</div> : null}
      </Section>
      <Section id="guides">
        <SectionTitle title={{ text: copy(home.guides?.title, HOME_GUIDES.title), attrs: L(H, 'guides.title') }}
          subtitle={{ text: copy(home.guides?.subtitle, HOME_GUIDES.subtitle), attrs: L(H, 'guides.subtitle') }} />
        {guides.length ? <div className="lp-grid3">{guides.map((post) => (
          <article key={post.id} className="lp-product">
            {post.coverImage?.url ? <Link href={blogPath(post.slug)} tabIndex={-1} aria-hidden="true">
              <Img media={{ ...post.coverImage, alt: post.coverAlt ?? post.coverImage.alt }} ratio="16/9" defaultFit="cover" sizes="(max-width: 620px) 92vw, 440px" />
            </Link> : null}
            <div className="lp-product-body"><h3><Link href={blogPath(post.slug)}>{post.title}</Link></h3>
              {post.excerpt ? <p>{post.excerpt}</p> : null}
            </div>
          </article>
        ))}</div> : null}
        <Link href={blogPath()} className="lp-link" {...L(H, 'guides.buttonText')}>{copy(home.guides?.buttonText, HOME_GUIDES.button)}</Link>
      </Section>
      <section id="quote" className="lp-contact-band lp-home-quote">
        <div>
          {home.inquiry?.titleHidden ? null : <h2 {...L(H, 'inquiry.title')}>{copy(home.inquiry?.title, HOME_INQUIRY.title, T.CONTACT_BAND_TEXTS.title[1])}</h2>}
          <p {...L(H, 'inquiry.text')}>{copy(home.inquiry?.text, HOME_INQUIRY.text, T.CONTACT_BAND_TEXTS.text[1])}</p>
          {settings.email ? <a href={`mailto:${settings.email}`} {...L(S, 'email')}>{settings.email}</a> : null}
        </div>
        <div className="lp-actions">
          {home.inquiry?.buttonTextHidden ? null : <LinkTo link={linkHref(home.inquiry?.link, draft) ?? { href: QUOTE, newTab: false }}
            className="lp-action" attrs={L(H, 'inquiry.buttonText')}>{copy(home.inquiry?.buttonText, HOME_INQUIRY.buttonText, T.CONTACT_BAND_TEXTS.buttonText[1])}</LinkTo>}
          {quoteWhatsapp ? <Link href={quoteWhatsapp} className="lp-outline" {...L(H, 'inquiry.whatsappText')}>
            {copy(home.inquiry?.whatsappText, HOME_INQUIRY.whatsappText)}
          </Link> : null}
        </div>
      </section>
    </div>
  )
}
