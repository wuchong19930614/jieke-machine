import { featuredProducts, groupFor, groupAnchor } from '@/lib/listGroups'
import { optionalLines } from '@/lib/server/publicLines'
import { blogTextAttrs, blogTextCss } from '@/lib/blogTypography'
import { ArrowRight, Factory, Globe, Handshake, MapPin, UsersRound } from 'lucide-react'
import type { Metadata } from 'next'
import Image, { getImageProps } from 'next/image'
import Link from 'next/link'
import { Fragment, type CSSProperties, type ReactNode } from 'react'

import { ImageModule } from '@/components/ImageModule'
import { CaseCard } from '@/components/CaseCard'
import { BannerCarousel } from '@/components/client/BannerCarousel'
import { PictureImage } from '@/components/client/PictureImage'
import { VideoEmbed } from '@/components/client/VideoEmbed'
import { Img } from '@/components/Img'
import { linkHref, LinkTo } from '@/components/LinkTo'
import { backgroundProps, deviceClass, orderedSections, Section, SectionTitle } from '@/components/Section'
import { withDefaults } from '@/content/defineTexts'
import {
  HOME_FACTORY, HOME_GUIDES, HOME_HERO, HOME_INQUIRY, HOME_MACHINES,
  HOME_PRODUCT_COPY, HOME_SEO, HOME_PHOTOS, HOME_DEFAULTS, HERO_PHOTOS, homeCompanyFigures,
} from '@/content/homepage'
import * as T from '@/content/texts'
import { HOME_SECTION_DEFAULT_BACKGROUND, HOME_SECTIONS, IMAGE_SECTION_MODULES, type HomeSectionKey } from '@/lib/constants'
import { getHomeCases, getHomePage, getProducts, getSettings, getUiTexts, isDraft } from '@/lib/data'
import { collectionDoc, globalDoc } from '@/lib/locate'
import { getLocator, locateGroup, type Locator, textStyleSheet } from '@/lib/locator'
import { getPayloadClient } from '@/lib/payload'
import { machineOnHome, productCategory } from '@/lib/productCategories'
import { buildMetadata } from '@/lib/seo'
import { blogPath, getPublicBlogPosts } from '@/lib/server/blogPublic'
import { whatsappLink } from '@/lib/whatsapp'
import { lineCardPath, lineCards } from '@/lib/homeLineCards'
import { imageAlt } from '@/content/imageAlt'
import { resolveBannerFile } from '@/lib/server/resolveBannerFile'
import { bannerImages, versionedImage } from '@/lib/bannerImages'
import { youtubeId } from '@/lib/youtube'
import type { HomePage, Media, Product } from '@/payload-types'

const statIcons = [Globe, UsersRound, Factory, Handshake, MapPin]
const H = globalDoc('home-page')
const S = globalDoc('site-settings')
const U = globalDoc('ui-texts')
const QUOTE = '/contact/#inquiry'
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
    return (await getPublicBlogPosts(await getPayloadClient(), { homeOnly: true })).docs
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
        <PictureImage mobileAlt={mobile?.url && mobile !== desktop ? imageAlt(mobile) : undefined}
          src={desktop.url} srcSet={bannerSet(desktop)} sizes="100vw" alt={imageAlt(desktop)} width={desktop.width ?? undefined} height={desktop.height ?? undefined}
          loading={first ? 'eager' : 'lazy'} fetchPriority={first ? 'high' : undefined} />
      </picture> : <DefaultPhoto photo={HERO_PHOTOS[position % HERO_PHOTOS.length]} wide first={first} />}
    </div>
    <div className="lp-banner-copy">
      {slide.kicker && !slide.kickerHidden ? <div className="lp-kicker" {...L(H, path + '.kicker')}>{slide.kicker}</div> : null}
      {first ? <h1 {...L(H, path + '.title')}>{title}</h1> : <h2 className="lp-h1" {...L(H, path + '.title')}>{title}</h2>}
      {subtitle ? <p {...L(H, path + '.subtitle')}>{subtitle}</p> : null}
      {description ? <p {...L(H, path + '.description')}>{description}</p> : null}
      {link && button ? <div className="lp-actions">
        <LinkTo link={link} className="lp-action" attrs={L(H, path + '.quoteButtonText')}>
          <ButtonLabel text={button} />
        </LinkTo>
      </div> : null}
    </div>
  </>
}

export default async function HomePageView() {
  const draft = await isDraft()
  const [home, settings, ui, L, catalog, homeCases, guides, lineCatalog] = await Promise.all([
    getHomePage(draft), getSettings(draft), getUiTexts(draft), getLocator(),
    getProducts(draft), getHomeCases(draft), getHomeGuides(), optionalLines(),
  ])
  const featuredLines = featuredProducts(
    catalog.filter(product => productCategory(product.category).value === 'production-lines'), lineCatalog,
  )
  const machines = catalog.filter((product) => productCategory(product.category).value === 'standalone-machine' &&
    machineOnHome(product.slug, product.homeCard?.featuredMachine))
  // Register styles before constructing blocks: L() reads the registry immediately.
  const styles = (
    <>
      {textStyleSheet(H, home)}
      {[...featuredLines, ...machines].map((product) =>
        textStyleSheet(collectionDoc('products', product.id), { homeCard: product.homeCard }))}
      {homeCases.map((item) => textStyleSheet(collectionDoc('cases', item.id), item))}
    </>
  )
  const { supplierLabel } = withDefaults(T.HOME_STATS_TEXTS, home.companyStats)
  const overrides = lineCards(home.productLines?.titleStyle)
  const imageIds = featuredLines.flatMap(({ slug }) => overrides[slug]?.imageId ?? [])
  const images = new Map<number, Media>()
  if (imageIds.length) {
    const { docs } = await (await getPayloadClient()).find({
      collection: 'media', where: { id: { in: imageIds } }, depth: 0, limit: imageIds.length,
    })
    for (const file of docs) if (file.mimeType?.startsWith('image/')) images.set(file.id, file)
  }
  const lines = withDefaults(T.HOME_LINES_TEXTS, home.productLines)
  const about = withDefaults(T.HOME_ABOUT_TEXTS, home.aboutIntro)
  const inquiry = withDefaults(T.HOME_INQUIRY_TEXTS, home.inquiry)
  const numbers = homeCompanyFigures(home.companyStats?.stats)
  const companyName = home.companyStats?.companyNameHidden ? '' : home.companyStats?.companyName?.trim() || settings.companyName
  const sections = orderedSections(home.sections, HOME_SECTIONS, HOME_SECTION_DEFAULT_BACKGROUND, IMAGE_SECTION_MODULES.map(item => item.value))
  const grid = (module: 'standalone' | 'productLines') => {
    const row = sections.find(section => section.module === module)?.row
    const columns = row?.columns || (module === 'standalone' ? '4' : '3')
    const mobile = row?.mobileColumns || '1'
    return {
      style: { '--catalog-columns': columns, '--catalog-mobile': mobile } as CSSProperties,
      sizes: `(max-width: 559px) ${90 / Number(mobile)}vw, (max-width: 999px) ${columns === '1' ? 90 : 45}vw, ${Math.ceil(100 / Number(columns))}vw`,
    }
  }
  const linesGrid = grid('productLines')
  const machinesGrid = grid('standalone')
  const bg = (module: (typeof HOME_SECTIONS)[number]['value']) =>
    sections.find((section) => section.module === module)?.background ?? { value: HOME_SECTION_DEFAULT_BACKGROUND[module] }
  const showStats = sections.some(({ module }) => module === 'companyStats')
  const showBrand = showStats && (companyName || supplierLabel)
  const configuredSlides = home.banners?.slides ?? []
  const bannerSlides = configuredSlides.flatMap((slide, index) =>
    slide.enabled !== false ? [{ slide, index }] : [])
  await Promise.all(bannerSlides.map(async (entry) => {
    const [desktopImage, mobileImage] = await Promise.all([
      resolveBannerFile(entry.slide.desktopImage), resolveBannerFile(entry.slide.mobileImage),
    ])
    entry.slide = { ...entry.slide, desktopImage, mobileImage }
  }))
  if (!configuredSlides.length) bannerSlides.push({ slide: { title: HOME_HERO.title, subtitle: HOME_HERO.subtitle, description: HOME_HERO.description }, index: 0 })

  const videoTexts = { playAria: ui.common.playVideo, videoError: ui.common.videoError, watchOnYouTube: ui.common.watchOnYouTube,
    contactUs: ui.common.contactUs, opensNewTab: ui.common.opensNewTab }
  function asset(config: Asset | undefined | null, image: keyof typeof HOME_DEFAULTS, label: string, field: Parameters<Locator>[0], path: string, video = false): ReactNode {
    const media = config?.status === 'approved' ? versionedImage(config.image) : null
    const videoId = video && config?.status === 'approved' ? youtubeId(config.videoUrl) : null
    const attrs = L(field, path + '.image')
    if (videoId) return <VideoEmbed videoId={videoId} title={label} attrs={L(field, path + '.videoUrl')}
      cover={media?.url ? { url: media.url, alt: imageAlt(media, config?.alt) } : null}
      texts={{ ...videoTexts, playAria: videoTexts.playAria.replace('{videoTitle}', label) }} />
    if (media) return <Img media={media} alt={config?.alt ?? undefined} ratio={image === 'factory' ? '6/5' : '16/9'}
      fit={image === 'factory' ? 'cover' : 'contain'}
      sizes={image === 'factory' ? '(max-width: 767px) 92vw, (max-width: 1440px) 44vw, 650px' : '(max-width: 767px) 92vw, (max-width: 1200px) 55vw, 960px'}
      attrs={attrs} />
    // Without a homepage override, CaseCard uses the case's own video, cover or gallery.
    if (image === 'project') return null
    return <div {...attrs}><DefaultPhoto photo={HOME_DEFAULTS[image]} wide={video} /></div>
  }
  function cardView(product: Product) {
    const fallback = HOME_PRODUCT_COPY.get(product.slug)
    const doc = collectionDoc('products', product.id)
    const card = product.homeCard
    const line = featuredLines.includes(product)
    const override = line ? overrides[product.slug] : undefined
    const customImage = versionedImage(images.get(override?.imageId ?? 0))
    const title = copy(override?.title, copy(card?.title, fallback?.title ?? product.name))
    const summary = copy(card?.summary, fallback?.summary ?? product.listSummary ?? '')
    const image = card?.asset?.status === 'approved' ? versionedImage(card.asset.image) : null
    const photo = fallback && HOME_DEFAULTS[fallback.image]
    const media = customImage ?? image ?? (!photo ? versionedImage(product.listImage) ?? versionedImage(product.heroImage) : null)
    const group = line ? groupFor(product, lineCatalog) : null
    const href = group ? `/products/#${groupAnchor(group)}` : `/products/${product.slug}/`
    const attrs = L(doc, 'homeCard.asset.image')
    const locateCard = (field: 'title' | 'button') => line && fallback && draft ? {
      'data-locate': `${H}#${lineCardPath(product.slug, field)}`,
      'data-locate-label': `首页 › 核心生产线 › ${fallback?.title ?? product.name} › ${field === 'title' ? '卡片标题' : '按钮文字'}`,
    } : {}
    const label = line ? (lines.buttonText && copy(override?.button, lines.buttonText)) : 'Learn More'
    return <article className="lp-catalog-card" key={product.id}>
      {(media || photo) && <Link href={href} className="lp-catalog-media" tabIndex={-1} aria-hidden="true">
        {media ? <Img media={media} alt={!customImage && image ? card?.asset?.alt ?? undefined : undefined} naturalAspectWhenContained={line} ratio="16/9"
          fit={line ? 'contain' : 'cover'} sizes={line ? linesGrid.sizes : machinesGrid.sizes} attrs={attrs} />
          : photo ? <div {...attrs}><DefaultPhoto photo={photo} wide={false} /></div> : null}
      </Link>}
      <div className="lp-catalog-body">
        <h3 {...L(doc, 'homeCard.title')} {...locateCard('title')}><Link href={href}>{title}</Link></h3>
        {!line && <>
          {summary ? <p {...L(doc, 'homeCard.summary')}>{summary}</p> : null}
          {card?.process?.trim() ? <p {...L(doc, 'homeCard.process')}>{card.process}</p> : null}
          {card?.application?.trim() ? <p {...L(doc, 'homeCard.application')}>{card.application}</p> : null}
        </>}
        {label ? <Link className="lp-action" href={href} aria-label={label + ' — ' + title}
          {...(line ? L(H, 'productLines.buttonText') : {})} {...locateCard('button')}><ButtonLabel text={label} /></Link> : null}
      </div>
    </article>
  }
  const caseText = withDefaults(T.HOME_CASES_TEXTS, home.featuredCases)
  const quoteWhatsapp = settings.whatsapp?.replace(/\D/g, '') ? whatsappLink(settings.whatsapp) : null
  const statsBg = backgroundProps(bg('companyStats'), 'lp-bg-blue')
  const quoteBg = backgroundProps(bg('inquiry'))
  const blocks: Record<HomeSectionKey, ReactNode> = {
    factoryGallery: null,
    banners: bannerSlides.length > 0 ? (
        <BannerCarousel className={deviceClass(bg('banners'))} texts={ui.banner}
          locate={locateGroup(L, U, 'banner', T.UI_BANNER)}
          slides={bannerSlides.map(({ slide, index }, position) =>
            <BannerSlide key={index} slide={slide} index={index} position={position} L={L} draft={draft} />)} />
      ) : null,
    productLines: featuredLines.length ? <Section id="lines" background={bg('productLines')} className="lp-home-production lp-catalog">
        <SectionTitle
          title={{ text: lines.title, attrs: L(H, 'productLines.title') }}
          subtitle={{ text: lines.subtitle, attrs: L(H, 'productLines.subtitle') }} />
        <div className="lp-catalog-grid" style={linesGrid.style}>{featuredLines.map(cardView)}</div>
      </Section> : null,
    companyStats: showBrand ? <div id="company-stats" className={`lp-store-company ${statsBg.className}`} style={statsBg.style}>
        <div className="lp-store-brandline">
          {supplierLabel ? <span {...L(H, 'companyStats.supplierLabel')}>{supplierLabel}</span> : null}
          {companyName ? <strong {...L(H, 'companyStats.companyName')}>{companyName}</strong> : null}
        </div>
      </div> : null,
    aboutIntro: (
        <Section id="company" background={bg('aboutIntro')} className="lp-home-story">
          <div className="lp-home-story-copy">
            {about.title ? <h2 {...L(H, 'aboutIntro.title')}>{about.title}</h2> : null}
            <p {...L(H, 'aboutIntro.summary')}>{copy(home.aboutIntro?.summary, HOME_FACTORY.summary)}</p>
            {about.buttonText ? <LinkTo link={linkHref(home.aboutIntro?.buttonLink, draft) ?? { href: '/about/', newTab: false }}
              className="lp-store-blue-button" attrs={L(H, 'aboutIntro.buttonText')}>
              {about.buttonText}
            </LinkTo> : null}
            {showStats ? (
              <ul id={showBrand ? undefined : 'company-stats'} className={`lp-home-metrics ${deviceClass(bg('companyStats'))}`}
                {...L(H, 'companyStats.stats')}>
                {numbers.map(({ value, label, index }, position) => {
                  const Icon = statIcons[position % statIcons.length]
                  return <li key={index ?? label}>
                    <Icon aria-hidden size={30} strokeWidth={1.5} />
                    <strong {...(index != null && L(H, `companyStats.stats.${index}.value`))}>{value}</strong>
                    <span {...(index != null && L(H, `companyStats.stats.${index}.label`))}>{label}</span>
                  </li>
                })}
              </ul>
            ) : null}
          </div>
          <div className="lp-home-story-photo">
            {asset(home.factory, 'factory', 'Factory Overview', H, 'factory')}
          </div>
        </Section>
      ),
    featuredCases: (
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
            ratio="16/9" variant="featured" videoTexts={videoTexts} mediaOverride={asset(item.homeAsset, 'project', item.title, doc, 'homeAsset', hasVideo)}
            labels={{ country: ui.caseList.countryLabel, equipment: ui.caseList.equipmentLabel }} />
        })}</div> : null}
      </Section>
    ),
    standalone: machines.length ? <Section id="standalone-equipment" background={bg('standalone')} className="lp-catalog">
        <SectionTitle title={{ text: copy(home.standalone?.title, HOME_MACHINES.title), attrs: L(H, 'standalone.title') }}
          subtitle={{ text: copy(home.standalone?.subtitle, HOME_MACHINES.subtitle), attrs: L(H, 'standalone.subtitle') }} />
        <Link className="lp-action lp-machines-more" href="/products/#standalone-machine">
          <ButtonLabel text="VIEW MORE" />
        </Link>
        <div className="lp-catalog-grid" style={machinesGrid.style}>{machines.map(cardView)}</div>
      </Section> : null,
    guides: (
      <Section id="guides" background={bg('guides')}>
        <SectionTitle title={{ text: copy(home.guides?.title, HOME_GUIDES.title), attrs: L(H, 'guides.title') }}
          subtitle={{ text: copy(home.guides?.subtitle, HOME_GUIDES.subtitle), attrs: L(H, 'guides.subtitle') }} />
        <style>{guides.map(post => blogTextCss(post.typography)).join('')}</style>
        {guides.length ? <div className="lp-grid3">{guides.map((post) => (
          <article key={post.id} className="lp-product">
            {post.coverImage?.url ? <Link href={blogPath(post.slug)} tabIndex={-1} aria-hidden="true">
              <Img media={post.coverImage} alt={post.coverAlt} ratio="16/9" defaultFit="cover" sizes="(max-width: 620px) 92vw, 440px" />
            </Link> : null}
            <div className="lp-product-body"><h3><Link {...blogTextAttrs(post.typography?.title)} href={blogPath(post.slug)}>{post.title}</Link></h3>
              {post.excerpt ? <p {...blogTextAttrs(post.typography?.excerpt)}>{post.excerpt}</p> : null}
            </div>
          </article>
        ))}</div> : null}
        <Link href={blogPath()} className="lp-link" {...L(H, 'guides.buttonText')}>{copy(home.guides?.buttonText, HOME_GUIDES.button)}</Link>
      </Section>
    ),
    inquiry: (
      <section id="quote" className={`lp-contact-band lp-home-quote ${quoteBg.className}`} style={quoteBg.style}>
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
    ),
  }
  return (
    <div className="lp-home lp-home-v2" data-home-topbar={home.showTopBar ? 'show' : 'hide'}>
      {styles}
      {!blocks.banners || !sections.some(section => section.module === 'banners') ? <h1 className="sr-only">{HOME_HERO.title}</h1> : null}
      {sections.map(({ module, row, index, background }) =>
        module === 'imageBanner' || module === 'imageGrid'
          ? <ImageModule key={row.id ?? index} row={row} index={index} background={background} doc={H} L={L} draft={draft} />
          : <Fragment key={module}>{blocks[module]}</Fragment>
      )}
    </div>
  )
}
