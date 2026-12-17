import { ArrowRight, ClipboardList, Award, Factory, Globe, Headset, Package, Settings, ShieldCheck, Truck, Users, Wrench, Zap } from 'lucide-react'
import type { Metadata } from 'next'
import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { CaseCard } from '@/components/CaseCard'
import { BannerCarousel } from '@/components/client/BannerCarousel'
import { VideoEmbed } from '@/components/client/VideoEmbed'
import { Img, mediaOf } from '@/components/Img'
import { linkHref, LinkTo } from '@/components/LinkTo'
import { backgroundProps, deviceClass, orderedSections, Section, SectionTitle } from '@/components/Section'
import { withDefaults } from '@/content/defineTexts'
import {
  HOME_APPLICATIONS, HOME_FACTORY, HOME_GUIDES, HOME_HERO, HOME_INQUIRY, HOME_MACHINES,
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
import { meaningful } from '@/content/productSeo'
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

function copy(value: string | null | undefined, fallback: string) {
  const text = value?.trim()
  return text || fallback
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
  return buildMetadata({
    settings, path: '/', pageName: settings.companyName || 'Home', isHome: true,
    seo: {
      ...home.seo,
      seoTitle: copy(home.seo?.seoTitle, HOME_SEO.title),
      seoDescription: copy(home.seo?.seoDescription, HOME_SEO.description),
    },
  })
}

// Keep the versioned original as fallback. Only resize supported public Blob photos.
function bannerSet(media: ReturnType<typeof versionedImage>) {
  if (!media?.url || !/^https:\/\/[\w-]+\.public\.blob\.vercel-storage\.com\//i.test(media.url)
    || !/^image\/(png|jpeg|webp|avif)$/.test(media.mimeType ?? '')) return undefined
  return getImageProps({ src: media.url, alt: '', width: media.width || 1920, height: media.height || 1000,
    quality: 85, sizes: '100vw' }).props.srcSet
}

function BannerSlide({ slide, index, position, L, draft }: { slide: Slide; index: number; position: number; L: Locator; draft: boolean }) {
  const first = position === 0
  const { desktop, mobile } = bannerImages(slide)
  const path = 'banners.slides.' + index
  const title = copy(slide.title, HOME_HERO.title)
  const subtitle = slide.subtitle?.trim()
  const description = slide.description?.trim()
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
        {mobile?.url && mobile !== desktop ? <source media="(max-width: 767px)" srcSet={bannerSet(mobile) || mobile.url} sizes="100vw" /> : null}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={desktop.url} srcSet={bannerSet(desktop)} sizes="100vw" alt={meaningful(desktop.alt) ?? ''} width={desktop.width ?? undefined} height={desktop.height ?? undefined}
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
  const featuredLines = catalog.filter((product) => product.showOnHome !== false && HOME_PRODUCT_COPY.has(product.slug) && productCategory(product.category).value === 'production-lines')
  const machines = catalog.filter((product) => productCategory(product.category).value === 'standalone-machine' &&
    (product.slug === 'tornado-cutting-machine' || (product.homeCard?.featuredMachine &&
      (product.homeCard.summary?.trim() || product.listSummary?.trim()) &&
      (versionedImage(product.listImage) || (product.homeCard.asset?.status === 'approved' && versionedImage(product.homeCard.asset.image))))))
  const homeCases = featuredCases.filter((item) => /\p{L}/u.test(item.title) && /\p{L}/u.test(item.summary ?? ''))
  const { supplierLabel } = withDefaults(T.HOME_STATS_TEXTS, home.companyStats)
  const lines = withDefaults(T.HOME_LINES_TEXTS, home.productLines)
  const about = withDefaults(T.HOME_ABOUT_TEXTS, home.aboutIntro)
  const support = withDefaults(T.HOME_SERVICES_TEXTS, home.services)
  const inquiry = withDefaults(T.HOME_INQUIRY_TEXTS, home.inquiry)
  const numbers = (home.companyStats?.stats ?? []).flatMap((row, index) =>
    row.value && row.label && row.source?.trim() ? [{ row, index }] : [])
  const companyName = home.companyStats?.companyNameHidden ? '' : home.companyStats?.companyName?.trim() || settings.companyName
  const sections = orderedSections(home.sections, HOME_SECTIONS, HOME_SECTION_DEFAULT_BACKGROUND)
  const bg = (module: (typeof HOME_SECTIONS)[number]['value']) =>
    sections.find((section) => section.module === module)?.background ?? { value: HOME_SECTION_DEFAULT_BACKGROUND[module] }
  const configuredSlides = home.banners?.slides ?? []
  const bannerSlides = configuredSlides.flatMap((slide, index) =>
    slide.enabled !== false ? [{ slide, index }] : [])
  if (!configuredSlides.length) bannerSlides.push({ slide: { title: HOME_HERO.title, subtitle: HOME_HERO.subtitle, description: HOME_HERO.description }, index: 0 })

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
  const visibleProducts = new Map([...featuredLines, ...machines].map(product => [product.slug, product]))
  const applications = HOME_APPLICATIONS.flatMap(preset => {
    const product = visibleProducts.get(preset.slug)
    return product ? [{ preset, product }] : []
  })

  function cardView(product: Product, application?: (typeof applications)[number]) {
    const fallback = HOME_PRODUCT_COPY.get(product.slug)
    const doc = collectionDoc('products', product.id)
    const card = application ? undefined : product.homeCard
    const title = copy(card?.title, application?.preset.title ?? fallback?.title ?? product.name)
    const summary = copy(card?.summary, application?.preset.summary ?? fallback?.summary ?? product.listSummary ?? '')
    const image = card?.asset?.status === 'approved' ? versionedImage(card.asset.image) : null
    const photo = application?.preset.photo ?? (fallback && HOME_DEFAULTS[fallback.image])
    const media = image ?? (!photo ? versionedImage(product.listImage) : null)
    const href = `/products/${product.slug}/`
    const attrs = application ? {} : L(doc, 'homeCard.asset.image')
    const line = !application && featuredLines.includes(product)
    const label = line ? lines.buttonText : 'Learn More'
    return <article className="lp-catalog-card" key={application?.preset.kind ?? product.id}>
      <Link href={href} className="lp-catalog-media" tabIndex={-1} aria-hidden="true">
        {media ? <Img media={media} alt={(image && meaningful(card?.asset?.alt)) || meaningful(media.alt) || title} ratio="4/3"
          fit="contain" sizes="(max-width: 559px) 90vw, (max-width: 999px) 45vw, 28vw" attrs={attrs} />
          : photo ? <div {...attrs}><DefaultPhoto photo={photo} wide={false} /></div> : null}
      </Link>
      <div className="lp-catalog-body">
        <h3 {...application ? {} : L(doc, 'homeCard.title')}><Link href={href}>{title}</Link></h3>
        {summary ? <p {...application ? {} : L(doc, 'homeCard.summary')}>{summary}</p> : null}
        {!application && product.homeCard?.process?.trim() ? <p {...L(doc, 'homeCard.process')}>{product.homeCard.process}</p> : null}
        {!application && product.homeCard?.application?.trim() ? <p {...L(doc, 'homeCard.application')}>{product.homeCard.application}</p> : null}
        {label ? <Link className="lp-action" href={href} aria-label={label + ' — ' + title}
          {...(line ? L(H, 'productLines.buttonText') : {})}>{label}<ArrowRight size={16} aria-hidden /></Link> : null}
      </div>
    </article>
  }
  const caseText = withDefaults(T.HOME_CASES_TEXTS, home.featuredCases)
  const services = home.services?.items ?? HOME_SERVICES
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
      {featuredLines.length ? <Section id="lines" background={bg('productLines')} className="lp-home-production lp-catalog">
        <SectionTitle
          title={{ text: lines.title, attrs: L(H, 'productLines.title') }}
          subtitle={{ text: lines.subtitle, attrs: L(H, 'productLines.subtitle') }} />
        <div className="lp-catalog-grid">{featuredLines.map(product => cardView(product))}</div>
      </Section> : null}
      {machines.length ? <Section id="standalone-equipment" className={machines.length === 1 ? 'lp-catalog lp-catalog-single' : 'lp-catalog'}>
        <SectionTitle title={{ text: copy(home.standalone?.title, HOME_MACHINES.title), attrs: L(H, 'standalone.title') }}
          subtitle={{ text: copy(home.standalone?.subtitle, HOME_MACHINES.subtitle), attrs: L(H, 'standalone.subtitle') }} />
        <div className="lp-catalog-grid">{machines.map(product => cardView(product))}</div>
      </Section> : null}
      {applications.length ? <Section id="processing-applications" className="lp-catalog">
        <SectionTitle title={{ text: 'Processing Applications' }} />
        <div className="lp-catalog-grid">{applications.map(item => cardView(item.product, item))}</div>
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
          <aside>{about.title ? <h2 {...L(H, 'aboutIntro.title')}>{about.title}</h2> : null}</aside>
          <div className="lp-store-about-copy">
            <p {...L(H, 'aboutIntro.summary')}>{copy(home.aboutIntro?.summary, HOME_FACTORY.summary)}</p>
            {about.buttonText ? <LinkTo link={linkHref(home.aboutIntro?.buttonLink, draft) ?? { href: '/about/', newTab: false }}
              className="lp-store-blue-button" attrs={L(H, 'aboutIntro.buttonText')}>
              {about.buttonText}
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
        <SectionTitle title={{ text: support.title, attrs: L(H, 'services.title') }}
          subtitle={{ text: support.subtitle, attrs: L(H, 'services.subtitle') }} />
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
            title={{ text: caseText.title, attrs: L(H, 'featuredCases.title') }}
            subtitle={{ text: caseText.subtitle, attrs: L(H, 'featuredCases.subtitle') }} />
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
          {!inquiry.title ? null : <h2 {...L(H, 'inquiry.title')}>{inquiry.title}</h2>}
          {inquiry.text ? <p {...L(H, 'inquiry.text')}>{inquiry.text}</p> : null}
          {settings.email ? <a href={`mailto:${settings.email}`} {...L(S, 'email')}>{settings.email}</a> : null}
        </div>
        <div className="lp-actions">
          {!inquiry.buttonText ? null : <LinkTo link={linkHref(home.inquiry?.link, draft) ?? { href: QUOTE, newTab: false }}
            className="lp-action" attrs={L(H, 'inquiry.buttonText')}>{inquiry.buttonText}</LinkTo>}
          {quoteWhatsapp ? <Link href={quoteWhatsapp} className="lp-outline" {...L(H, 'inquiry.whatsappText')}>
            {copy(home.inquiry?.whatsappText, HOME_INQUIRY.whatsappText)}
          </Link> : null}
        </div>
      </section>
    </div>
  )
}
