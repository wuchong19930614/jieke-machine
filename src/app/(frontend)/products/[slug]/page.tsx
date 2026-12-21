// 产品详情（技术方案 3.4、4.4）：14 个模块按本产品的“模块顺序”渲染，没有内容的模块整块不输出
import { Download, MessageCircle } from 'lucide-react'
import { companionFor, companionLabel } from '@/lib/productCompanion'
import { imageAlt } from '@/content/imageAlt'
import { meaningful, productCopy } from '@/content/productSeo'
import type { Metadata } from 'next'
import Link from 'next/link'
import React from 'react'

import { notFoundMetadata } from '@/components/AuxPage'
import { CaseCard } from '@/components/CaseCard'
import { Equipment, Materials, Workflow, LineVideos } from '@/components/LineModules'
import { imageIds, layoutFor, lineLayout } from '@/lib/productionLines'
import { productCategory } from '@/lib/productCategories'
import { lineImages, optionalLines } from '@/lib/server/publicLines'
import { GarlicWorkflow } from '@/components/GarlicWorkflow'
import { InquiryForm } from '@/components/client/InquiryForm'
import { ZoomButton } from '@/components/client/Lightbox'
import { ProcessSteps } from '@/components/client/ProcessSteps'
import { ProductChatButton } from '@/components/client/ProductChatButton'
import { ProductPreviewSections, PreviewWorkflow } from '@/components/client/ProductPreviewSections'
import { VideoEmbed } from '@/components/client/VideoEmbed'
import { CurrentProduct, WhatsAppLink } from '@/components/client/WhatsAppLink'
import { Img, mediaOf, pickRatio } from '@/components/Img'
import { hasRichText, RichText } from '@/components/RichText'
import { backgroundProps, type BackgroundSpec, Breadcrumbs, crumbHome, crumbNav, orderedSections, Section, SectionTitle } from '@/components/Section'
import { SpecTable } from '@/components/SpecTable'
import { fill } from '@/content/defineTexts'
import { overrideTexts } from '@/content/overrideFields'
import { FORM_TEXTS } from '@/content/texts'
import { PRODUCT_SECTION_DEFAULT_BACKGROUND, PRODUCT_SECTIONS, type ProductSectionKey } from '@/lib/constants'
import { getCountries } from '@/lib/countries'
import { getProducts, getProduct, getSettings, getTheme, getUiTexts, isDraft, isVisibleDoc, publishedSlugs } from '@/lib/data'
import { collectionDoc, globalDoc } from '@/lib/locate'
import { getLocator, locateGroup, textStyleSheet } from '@/lib/locator'
import { redirectOr404 } from '@/lib/redirectOr404'
import { breadcrumbJsonLd, buildMetadata, JsonLd } from '@/lib/seo'
import { siteUrl } from '@/lib/previewPath'
import { defaultRatio } from '@/lib/theme'
import { normalizeSpecTable, publicRows } from '@/lib/specTable'
import { youtubeId } from '@/lib/youtube'
import type { Case, Product } from '@/payload-types'

type Params = { params: Promise<{ slug: string }> }

export const dynamicParams = true

export async function generateStaticParams() {
  return (await publishedSlugs('products')).map((doc) => ({ slug: doc.slug }))
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params
  const draft = await isDraft()
  const [product, settings] = await Promise.all([getProduct(slug, draft), getSettings(draft)])
  if (!product) return notFoundMetadata(draft)
  const copy = productCopy(product.slug, product.name)
  return buildMetadata({
    settings,
    path: `/products/${product.slug}/`,
    pageName: copy?.title ?? product.name,
    description: meaningful(product.listSummary) || meaningful(product.heroSummary) || copy?.summary,
    seo: { ...product.seo, seoTitle: meaningful(product.seo?.seoTitle) || (copy && copy.title + ' | JIEKE') },
    image: mediaOf(product.listImage) ?? mediaOf(product.heroImage),
  })
}

function formatSize(bytes?: number | null): string {
  if (!bytes) return ''
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}

export default async function ProductPage({ params }: Params) {
  const { slug } = await params
  const draft = await isDraft()
  const [product, settings, ui, theme, L] = await Promise.all([getProduct(slug, draft), getSettings(draft), getUiTexts(draft), getTheme(draft), getLocator()])
  if (!product) return redirectOr404(`/products/${slug}/`)

  const copy = productCopy(product.slug, product.name)
  const heading = copy?.title ?? product.name
  const intro = meaningful(product.heroSummary) || copy?.summary || product.heroSummary
  const P = collectionDoc('products', product.id)
  // 文字样式要在生成页面内容之前登记（见 lib/locator.ts）
  const textStyles = textStyleSheet(P, product)
  const t = { ...ui.product, ...overrideTexts(product.sectionTexts) }
  const U = globalDoc('ui-texts')
  // Editable record typography wins when set; otherwise the template's style applies.
  // Keep draft localization on the record editor, not the template.
  const titleAttrs = (key: keyof typeof ui.product, path = `sectionTexts.${key}`) =>
    ({ ...L(U, `product.${key}`), ...L(P, path) })
  const isLine = productCategory(product.category).value === 'production-lines'
  const legacyGarlic = isLine && /garlic/i.test(product.name)
  const catalog = isLine ? await optionalLines() : null
  const line = catalog?.lines[product.id]
  const category = catalog?.categories.find(c => c.id === line?.category)
  const imageFor = await lineImages(line ? imageIds(line) : [])
  const relatedProducts = (product.relatedProducts ?? []).filter((p): p is Product => isVisibleDoc<Product>(p, draft) && p.id !== product.id && (!isLine || productCategory(p.category).value === 'production-lines'))
  const relatedCases = (product.relatedCases ?? []).filter((c): c is Case => isVisibleDoc<Case>(c, draft))
  const relatedStyles = [
    ...relatedProducts.map((item) => textStyleSheet(collectionDoc('products', item.id), { nameStyle: item.nameStyle })),
    ...relatedCases.map((item) => textStyleSheet(collectionDoc('cases', item.id), item)),
  ]
  const visible = <T extends { visible?: boolean | null }>(list: T[] | null | undefined) =>
    (list ?? []).map((item, index) => ({ item, index })).filter(({ item }) => item.visible !== false)
  // 产品自己填的文字优先；勾选“隐藏”时为空串；没填时用界面文案模板（模板也可能被隐藏）
  const own = (hidden: boolean | null | undefined, value: string | null | undefined, fallback: string) => (hidden ? '' : value || fallback)
  const heroKicker = own(product.heroKickerHidden, product.heroKicker, t.heroKicker)
  const proposalTitle = own(product.proposalTitleHidden, product.proposalTitle, t.proposalTitle)
  const proposalButton = own(product.proposalButtonTextHidden, product.proposalButtonText, t.proposalButton)
  const formTitle = own(product.formTitleHidden, product.formTitle, t.inquiryTitle)
  const formIntro = own(product.formIntroHidden, product.formIntro, t.inquiryIntro)
  const brochure = mediaOf(product.brochure)
  type Module = ProductSectionKey | 'materials' | 'equipment'
  const original = orderedSections(product.sections, PRODUCT_SECTIONS, PRODUCT_SECTION_DEFAULT_BACKGROUND)
  const layout = isLine ? lineLayout(line?.layout ?? layoutFor(product.sections)) : null
  const sections: { module: Module; background: BackgroundSpec }[] = layout ? layout.filter(r => r.visible).map(r => {
    const module = r.key as Module
    const row = product.sections?.find(s => s.module === module)
    const fallback = module === 'equipment' || module === 'materials' ? 'default' : PRODUCT_SECTION_DEFAULT_BACKGROUND[module]
    return { module, background: { value: row?.background || fallback, color: row?.backgroundColor, image: row?.backgroundImage, overlay: row?.backgroundOverlay, device: row?.device } }
  }) : original
  const target = companionFor(slug)
  const linkText = target ? companionLabel(product.nameStyle, target.label).trim() : ''
  const pair = linkText && target?.slug
  const linked = sections.some(s => s.module === 'relatedProducts') && product.relatedProducts?.some(
    item => isVisibleDoc<Product>(item, draft) && item.slug === pair,
  )
  const companion = pair && copy && !linked && sections.some(s => s.module === 'hero') ? await getProduct(pair, false) : null
  const hasInquiry = sections.some(({ module, background }) => module === 'inquiry' && (!background.device || background.device === 'all'))
  const inquiryHref = hasInquiry ? '#inquiry' : '/contact/?product=' + encodeURIComponent(product.slug) + '#inquiry'
  const zoomLabel = ui.common.clickToEnlarge
  const videoTexts = { playAria: ui.common.playVideo, videoError: ui.common.videoError, watchOnYouTube: ui.common.watchOnYouTube, contactUs: ui.common.contactUs, opensNewTab: ui.common.opensNewTab }

  const zoomable = (field: 'overviewImage' | 'flowImage' | 'detailImage', defaultFit: 'contain' | 'cover', ratioKey: string) => {
    const media = mediaOf(product[field])
    if (!media?.url) return null
    const ratio = pickRatio(product, field)
    const fit = product[`${field}Fit` as 'overviewImageFit']
    return (
      <div className="lp-wide-image">
        <ZoomButton items={[{ src: media.url, alt: imageAlt(media), caption: media.caption, width: media.width, height: media.height }]} label={zoomLabel}>
          <Img media={media} ratio={ratio} fit={fit} defaultRatio={ratioKey} defaultFit={defaultFit} sizes="(max-width: 1311px) 90vw, 1180px" attrs={L(P, field)} />
        </ZoomButton>
      </div>
    )
  }

  const render = (module: Module, background: BackgroundSpec): React.ReactNode => {
    switch (module) {
      case 'hero': {
        const bg = backgroundProps(background)
        return (
          <div key={module} className={`lp-solution-hero ${bg.className}`} style={bg.style}>
            <Img media={product.heroImage} ratio={pickRatio(product, 'heroImage')} fit={product.heroImageFit} defaultRatio="original" defaultFit="contain" sizes="(max-width: 1311px) 90vw, 1180px" className="lp-detail-banner" priority attrs={L(P, 'heroImage')} />
            <div className="lp-solution-heading">
              {heroKicker ? (
                <div className="lp-kicker" {...titleAttrs('heroKicker', 'heroKicker')}>
                  {heroKicker}
                </div>
              ) : null}
              <h1 {...L(P, 'name')}>{heading}</h1>
              {intro ? (
                <p className="lp-muted" style={{ whiteSpace: 'pre-line' }} {...L(P, 'heroSummary')}>
                  {intro}
                </p>
              ) : null}
              {copy && !meaningful(product.heroSummary) && <p>{copy.guidance}</p>}
              {companion && productCopy(companion.slug, companion.name) && <Link className="lp-link" href={'/products/' + companion.slug + '/'} {...L(P, 'companionLabel')}>
                {linkText}
              </Link>}
              <div className="lp-actions">
                {t.heroButton ? (
                  <a href={inquiryHref} className="lp-action" {...titleAttrs('heroButton')}>
                    {t.heroButton}
                  </a>
                ) : null}
                {/\d/.test(settings.whatsapp) ? (
                  <WhatsAppLink
                    number={settings.whatsapp}
                    message={fill(settings.whatsappTexts.productMessage, { productName: product.name }) || settings.whatsappTexts.message}
                    productMessage={settings.whatsappTexts.productMessage}
                    className="lp-outline lp-product-whatsapp"
                    aria-label={ui.common.whatsappAria}
                    data-track="click_whatsapp"
                    data-track-location="product_hero"
                  >
                    <MessageCircle size={16} aria-hidden="true" /> {ui.mobileBar.whatsapp}
                  </WhatsAppLink>
                ) : null}
                <ProductChatButton label={settings.redPanel.startChat} />
                {brochure?.url ? (
                  <a
                    href={brochure.url}
                    className="lp-outline lp-brochure"
                    download
                    target="_blank"
                    rel="noopener"
                    data-track="download_brochure"
                    data-track-product={product.name}
                    {...L(P, 'brochure')}
                  >
                    {/* 按钮文字单独标注，产品手册分组里给“手册下载按钮”设的文字样式作用在这里 */}
                    <Download size={16} aria-hidden="true" /> <span {...titleAttrs('brochureButton')}>{t.brochureButton}</span>
                    <small {...titleAttrs('brochureMeta')}>{fill(t.brochureMeta, { fileSize: formatSize(brochure.filesize) })}</small>
                  </a>
                ) : null}
              </div>
            </div>
          </div>
        )
      }
      case 'applications': {
        if (isLine) return null
        const items = visible(product.applications).filter(({ item }) => item.name)
        if (!items.length) return null
        const isProduce = slug === '3123'
        const imageSizes = isProduce && items.length === 1
          ? '(max-width: 767px) 90vw, (max-width: 1200px) 38vw, 440px'
          : '(max-width: 767px) 50vw, 240px'
        return (
          <Section key={module} background={background} className={isProduce ? 'lp-produce-applications' : undefined}>
            <SectionTitle title={{ text: t.applicationsTitle, attrs: titleAttrs('applicationsTitle') }} subtitle={{ text: t.applicationsSubtitle, attrs: titleAttrs('applicationsSubtitle') }} />
            <ul className="lp-grid4 lp-applications" aria-label={t.applicationsAria}>
              {items.map(({ item, index }) => (
                <li key={index} className="lp-application">
                  <Img media={item.image} ratio={pickRatio(item, 'image')} fit={item.imageFit} defaultRatio={defaultRatio(theme, 'application')} defaultFit="cover" sizes={imageSizes} attrs={L(P, `applications.${index}.image`)} />
                  <strong {...L(P, `applications.${index}.name`)}>{item.name}</strong>
                </li>
              ))}
            </ul>
          </Section>
        )
      }
      case 'introduction':
        if (!hasRichText(product.introduction) && !mediaOf(product.overviewImage)) return null
        return (
          <Section key={module} background={background}>
            <div className="lp-article">
              {t.introKicker ? (
                <div className="lp-kicker" {...titleAttrs('introKicker')}>
                  {t.introKicker}
                </div>
              ) : null}
              {t.introTitle ? <h2 {...titleAttrs('introTitle')}>{t.introTitle}</h2> : null}
              <RichText data={product.introduction} attrs={L(P, 'introduction')} />
              {zoomable('overviewImage', 'contain', 'original')}
            </div>
          </Section>
        )
      case 'features':
        if (!hasRichText(product.features) && !product.proposalText) return null
        return (
          <Section key={module} background={background}>
            <div className="lp-article">
              {hasRichText(product.features) ? (
                <>
                  {t.featuresTitle ? <h3 {...titleAttrs('featuresTitle')}>{t.featuresTitle}</h3> : null}
                  <RichText data={product.features} attrs={L(P, 'features')} />
                </>
              ) : null}
              {proposalTitle || product.proposalText || proposalButton ? (
                <div className="lp-proposal">
                  <div>
                    {proposalTitle ? <h3 {...titleAttrs('proposalTitle', 'proposalTitle')}>{proposalTitle}</h3> : null}
                    {product.proposalText ? (
                      <p className="lp-muted" style={{ margin: 0 }} {...L(P, 'proposalText')}>
                        {product.proposalText}
                      </p>
                    ) : null}
                  </div>
                  {proposalButton ? (
                    <a href={inquiryHref} className="lp-action" {...titleAttrs('proposalButton', 'proposalButtonText')}>
                      {proposalButton}
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Section>
        )
      case 'materials':
        return line?.materials.length ? <Section key={module} background={background}><Materials line={line} image={imageFor} /></Section> : null
      case 'equipment':
        return line?.equipment.some(e => e.visible) ? <Section key={module} background={background}><Equipment line={line} image={imageFor} /></Section> : null
      case 'process':
        if (!(draft && isLine) && !line?.steps.length && !hasRichText(product.processText) && !mediaOf(product.flowImage)) return null
        return (
          <Section key={module} background={background}>
            <div className={line?.steps.length || legacyGarlic ? 'lp-article garlic-process' : 'lp-article'}>
              {t.processTitle ? <h3 {...titleAttrs('processTitle')}>{t.processTitle}</h3> : null}
              <RichText data={product.processText} attrs={L(P, 'processText')} />
              {draft && isLine ? <PreviewWorkflow>{legacyGarlic && <GarlicWorkflow data={product.processText} />}</PreviewWorkflow> : line?.steps.length ? <Workflow line={line} image={imageFor} /> : legacyGarlic && <GarlicWorkflow data={product.processText} />}
              {zoomable('flowImage', 'contain', 'original')}
            </div>
          </Section>
        )
      case 'specs': {
        const table = <SpecTable
          value={product.specTable}
          texts={t}
          caption={t.specsTitle ? `${product.name} ${t.specsTitle}` : product.name}
          attrs={{
            cells: L(P, 'specTable'),
            specsModel: titleAttrs('specsModel'),
            specsSwipe: titleAttrs('specsSwipe'),
            specsEmpty: titleAttrs('specsEmpty'),
          }}
        />
        // 没有公开且填了数值的行时整个模块不显示，避免只剩标题
        const spec = normalizeSpecTable(product.specTable)
        if (!spec.models.length || !publicRows(spec).length) return null
        return (
          <Section key={module} background={background} id="specifications">
            <div className="lp-article">
              {t.specsTitle ? <h3 {...titleAttrs('specsTitle')}>{t.specsTitle}</h3> : null}
              {table}
              {/* 顶部横幅的下载按钮容易被忽略，参数表下方再放一个入口（后台可关闭） */}
              {brochure?.url && product.brochureInSpecs !== false ? (
                <a
                  href={brochure.url}
                  className="lp-brochure-card"
                  download
                  target="_blank"
                  rel="noopener"
                  data-track="download_brochure"
                  data-track-location="specs"
                  data-track-product={product.name}
                  {...L(P, 'brochureInSpecs')}
                >
                  <Download size={20} aria-hidden="true" />
                  <span className="lp-brochure-card__text">
                    <b {...L(P, 'name')}>{product.name}</b>
                    <small {...titleAttrs('brochureMeta')}>{fill(t.brochureMeta, { fileSize: formatSize(brochure.filesize) })}</small>
                  </span>
                  <span className="lp-brochure-card__button" {...titleAttrs('brochureButton')}>
                    {t.brochureButton}
                  </span>
                </a>
              ) : null}
            </div>
          </Section>
        )
      }
      case 'audience':
        if (!hasRichText(product.audience) && !hasRichText(product.projectSupport) && !mediaOf(product.detailImage)) return null
        return (
          <Section key={module} background={background}>
            <div className="lp-article">
              <div className="lp-split" style={{ alignItems: 'start' }}>
                {hasRichText(product.audience) ? (
                  <div>
                    {t.audienceTitle ? <h3 {...titleAttrs('audienceTitle')}>{t.audienceTitle}</h3> : null}
                    <RichText data={product.audience} attrs={L(P, 'audience')} />
                  </div>
                ) : null}
                {hasRichText(product.projectSupport) ? (
                  <div>
                    {t.supportTitle ? <h3 {...titleAttrs('supportTitle')}>{t.supportTitle}</h3> : null}
                    <RichText data={product.projectSupport} attrs={L(P, 'projectSupport')} />
                  </div>
                ) : null}
              </div>
              {zoomable('detailImage', 'cover', defaultRatio(theme, 'equipment'))}
            </div>
          </Section>
        )
      case 'faqs': {
        const faqs = visible(product.faqs).filter(({ item }) => item.question && item.answer)
        if (!faqs.length) return null
        return (
          <Section key={module} background={background}>
            <div className="lp-article">
              {t.faqTitle ? <h3 {...titleAttrs('faqTitle')}>{t.faqTitle}</h3> : null}
              {faqs.map(({ item, index }) => (
                <details key={index} className="lp-faq">
                  <summary {...L(P, `faqs.${index}.question`)}>{item.question}</summary>
                  <p {...L(P, `faqs.${index}.answer`)}>{item.answer}</p>
                </details>
              ))}
            </div>
          </Section>
        )
      }
      case 'video': {
        if (!draft && line?.videos.length) return line.videos.some(v => v.visible) ? <Section key={module} background={background}><LineVideos line={line} image={imageFor} texts={videoTexts} /></Section> : null
        const id = youtubeId(product.videoUrl)
        if (!id) return null
        const title = own(product.videoTitleHidden, product.videoTitle, t.videoTitle)
        // 标题被隐藏时，播放器的朗读名仍需要一个名字
        const playerTitle = title || product.name
        const cover = mediaOf(product.videoCover)
        return (
          <Section key={module} background={background}>
            <div className="lp-article" {...L(P, 'videoUrl')}>
              {title ? <h3 {...titleAttrs('videoTitle', 'videoTitle')}>{title}</h3> : null}
              <VideoEmbed
                videoId={id}
                title={playerTitle}
                cover={cover?.url ? { url: cover.url, alt: imageAlt(cover) } : null}
                texts={{ ...videoTexts, playAria: fill(ui.common.playVideo, { videoTitle: playerTitle }) || ui.common.playVideoGeneric }}
                textAttrs={{
                  videoError: L(U, 'common.videoError'),
                  watchOnYouTube: L(U, 'common.watchOnYouTube'),
                  contactUs: L(U, 'common.contactUs'),
                }}
              />
            </div>
          </Section>
        )
      }
      case 'advantages': {
        const items = visible(product.advantages).filter(({ item }) => item.title)
        if (!items.length) return null
        return (
          <Section key={module} background={background} className="lp-benefits">
            <SectionTitle title={{ text: t.advantagesTitle, attrs: titleAttrs('advantagesTitle') }} subtitle={{ text: t.advantagesSubtitle, attrs: titleAttrs('advantagesSubtitle') }} />
            <div className="lp-grid3">
              {items.map(({ item, index }, i) => (
                <div key={index}>
                  <span className="lp-num" aria-hidden="true">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <h3 {...L(P, `advantages.${index}.title`)}>{item.title}</h3>
                  {item.description ? (
                    <p className="lp-product-advantage-description" {...L(P, `advantages.${index}.description`)}>
                      {item.description}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </Section>
        )
      }
      case 'processSteps': {
        const steps = visible(product.processSteps).filter(({ item }) => item.title)
        if (!steps.length) return null
        return (
          <Section key={module} background={background}>
            <ProcessSteps
              ariaLabel={t.stepsAria}
              stepAria={t.stepAria}
              header={
                <>
                  {t.stepsKicker ? (
                    <div className="lp-kicker" {...titleAttrs('stepsKicker')}>
                      {t.stepsKicker}
                    </div>
                  ) : null}
                  {t.stepsTitle ? <h2 {...titleAttrs('stepsTitle')}>{t.stepsTitle}</h2> : null}
                  {t.stepsSubtitle ? (
                    <p className="lp-muted" {...titleAttrs('stepsSubtitle')}>
                      {t.stepsSubtitle}
                    </p>
                  ) : null}
                </>
              }
              steps={steps.map(({ item, index }) => ({
                // 用列表行的固定编号，调整顺序或删除条目后选中状态不会错位
                key: item.id ?? `step-${index}`,
                title: item.title,
                titleAttrs: L(P, `processSteps.${index}.title`) as Record<string, string>,
                panel: (
                  <>
                    <Img media={item.image} ratio={pickRatio(item, 'image')} fit={item.imageFit} defaultRatio={defaultRatio(theme, 'equipment')} defaultFit="contain" sizes="(max-width: 767px) 100vw, 640px" attrs={L(P, `processSteps.${index}.image`)} />
                    <h3 {...L(P, `processSteps.${index}.title`)}>{item.title}</h3>
                    {item.description ? (
                      <p className="lp-muted" style={{ whiteSpace: 'pre-line' }} {...L(P, `processSteps.${index}.description`)}>
                        {item.description}
                      </p>
                    ) : null}
                  </>
                ),
              }))}
            />
          </Section>
        )
      }
      case 'relatedProducts': {
        const list = relatedProducts
        if (!list.length) return null
        return (
          <Section key={module} background={background}>
            <SectionTitle title={{ text: t.relatedTitle, attrs: titleAttrs('relatedTitle') }} subtitle={{ text: t.relatedSubtitle, attrs: titleAttrs('relatedSubtitle') }} />
            <div className="lp-grid3" {...L(P, 'relatedProducts')}>
              {list.map((item) => {
                const doc = collectionDoc('products', item.id)
                return (
                  <article key={item.id} className="lp-product">
                    <Img media={item.listImage} ratio={pickRatio(item, 'listImage')} fit={item.listImageFit} defaultRatio={defaultRatio(theme, 'equipment')} sizes="(max-width: 767px) 100vw, 400px" attrs={L(doc, 'listImage')} />
                    <div className="lp-product-body">
                      <h3 {...L(doc, 'name')}>
                        <Link href={`/products/${item.slug}/`}>{item.name}</Link>
                      </h3>
                      {t.relatedButton ? (
                        <Link href={`/products/${item.slug}/`} className="lp-link" {...titleAttrs('relatedButton')}>
                          {t.relatedButton}
                        </Link>
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>
          </Section>
        )
      }
      case 'relatedCases': {
        const list = relatedCases
        if (!list.length) return null
        return (
          <Section key={module} background={background}>
            <SectionTitle title={{ text: t.casesTitle, attrs: titleAttrs('casesTitle') }} subtitle={{ text: t.casesSubtitle, attrs: titleAttrs('casesSubtitle') }} />
            <div className="lp-grid3" {...L(P, 'relatedCases')}>
              {list.map((item) => (
                <CaseCard
                  key={item.id}
                  item={item}
                  L={L}
                  buttonText={t.casesButton}
                  buttonAttrs={titleAttrs('casesButton')}
                  ratio={defaultRatio(theme, 'case')}
                  variant="related"
                  draft={draft}
                />
              ))}
            </div>
          </Section>
        )
      }
      case 'inquiry':
        return (
          <Section key={module} background={background} id="inquiry">
            <div className="lp-split lp-detail-main">
              <div>
                {t.inquiryKicker ? (
                  <div className="lp-kicker" {...titleAttrs('inquiryKicker')}>
                    {t.inquiryKicker}
                  </div>
                ) : null}
                {formTitle ? <h2 {...titleAttrs('inquiryTitle', 'formTitle')}>{formTitle}</h2> : null}
                {formIntro ? (
                  <p className="lp-muted" {...titleAttrs('inquiryIntro', 'formIntro')}>
                    {formIntro}
                  </p>
                ) : null}
                <Img media={product.contactImage} ratio={pickRatio(product, 'contactImage')} fit={product.contactImageFit} defaultRatio={defaultRatio(theme, 'equipment')} defaultFit="cover" sizes="(max-width: 767px) 100vw, 560px" attrs={L(P, 'contactImage')} />
              </div>
              <InquiryForm
                source="product_page"
                texts={settings.form}
                countries={getCountries()}
                businessEmail={settings.email}
                product={{ id: product.id, name: product.name, code: product.productCode }}
                turnstileSiteKey={settings.turnstileSiteKey}
                locate={locateGroup(L, globalDoc('site-settings'), 'formTexts', FORM_TEXTS)}
              />
            </div>
          </Section>
        )
      default:
        return null
    }
  }

  const machines = draft && isLine ? (await getProducts(false)).filter(p=>productCategory(p.category).value==='standalone-machine').map(({id,name,slug,listImage,heroImage})=>({id,name,slug,listImage,heroImage})) : []
  const previewSections = draft ? Object.fromEntries(PRODUCT_SECTIONS.map(({ value }) => {
    const background = sections.find(({ module }) => module === value)?.background
    return [value, render(value, background ?? { value: PRODUCT_SECTION_DEFAULT_BACKGROUND[value] })]
  })) : null
  const base = siteUrl()
  const image = mediaOf(product.listImage) ?? mediaOf(product.heroImage)

  return (
    <div className="lp-product-detail">
      {textStyles}
      {relatedStyles}
      <div className="lp-detail-breadcrumb">
        <Breadcrumbs
          label={ui.common.breadcrumb}
          items={[crumbHome(ui.common.home, L), crumbNav('/products/', settings.nav.products, 'products', L), ...(category ? [{ text: category.name, href: '/production-lines/' + category.slug + '/' }] : []), { text: product.name, attrs: L(P, 'name') }]}
        />
      </div>
      {!draft && !sections.some(s => s.module === 'hero') && <h1 className="sr-only">{heading}</h1>}
      {previewSections ? (
        <ProductPreviewSections key={product.id} id={String(product.id)} savedOrder={sections.map(({ module }) => module)} sections={previewSections} hasProcessContent={!!(hasRichText(product.processText) || mediaOf(product.flowImage))} videoBackground={sections.find(s=>s.module==='video')?.background} initialLine={line} isLine={isLine} machines={machines} texts={videoTexts} />
      ) : sections.map(({ module, background }) => render(module, background))}
      {/* 本页的 WhatsApp 链接预填带产品名的消息 */}
      <CurrentProduct name={product.name} />
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: ui.common.home, path: '/' },
            { name: settings.nav.products, path: '/products/' },
            ...(category ? [{ name: category.name, path: '/production-lines/' + category.slug + '/' }] : []),
            { name: product.name, path: `/products/${product.slug}/` },
          ]),
          {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: heading,
            sku: product.productCode || undefined,
            description: meaningful(product.listSummary) || meaningful(intro),
            image: image?.url ? new URL(image.url, base).href : undefined,
            brand: settings.companyName ? { '@type': 'Brand', name: settings.companyName } : undefined,
            url: `${base}/products/${product.slug}/`,
          },
        ]}
      />
    </div>
  )
}
