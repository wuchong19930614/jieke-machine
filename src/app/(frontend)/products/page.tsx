import { catalogLinks } from '@/lib/productionLines'
import styles from '@/components/ProductionLines.module.css'
// 产品列表（技术方案 3.3、4.4）：按后台拖动的顺序显示全部已发布产品
import type { Metadata } from 'next'
import { optionalLines } from '@/lib/server/publicLines'
import Link from 'next/link'

import { ProductCategoryNav } from '@/components/client/ProductCategoryNav'
import { pickRatio } from '@/components/Img'
import { ProductListCard } from '@/components/ProductListCard'
import { Breadcrumbs, crumbHome, crumbNav, PageBanner, Section } from '@/components/Section'
import { withDefaults } from '@/content/defineTexts'
import { PRODUCT_LIST_CARD_TEXTS, PRODUCTS_PAGE_TEXTS } from '@/content/texts'
import { getProducts, getProductsPage, getSettings, getUiTexts, isDraft } from '@/lib/data'
import { globalDoc } from '@/lib/locate'
import { getLocator, textStyleSheet } from '@/lib/locator'
import { groupProducts, orderByListCards } from '@/lib/productCategories'
import { breadcrumbJsonLd, buildMetadata, JsonLd } from '@/lib/seo'

const G = globalDoc('products-page')

export async function generateMetadata(): Promise<Metadata> {
  const draft = await isDraft()
  const [settings, page] = await Promise.all([getSettings(draft), getProductsPage(draft)])
  const texts = withDefaults(PRODUCTS_PAGE_TEXTS, page)
  return buildMetadata({ settings, path: '/products/', pageName: texts.title, description: texts.intro === 'Solution For Food Processing Production Line' || !texts.intro ? 'Compare production lines and individual machines by processing step, raw material and finished product. View equipment details or request a quote.' : texts.intro, seo: page.seo })
}

export default async function ProductsListPage() {
  const draft = await isDraft()
  const [page, products, settings, ui, L] = await Promise.all([
    getProductsPage(draft),
    getProducts(draft),
    getSettings(draft),
    getUiTexts(draft),
    getLocator(),
  ])
  const texts = withDefaults(PRODUCTS_PAGE_TEXTS, page)
  // 文字样式要在生成页面内容之前登记（见 lib/locator.ts）
  const textStyles = textStyleSheet(G, page)
  const labels = withDefaults(PRODUCT_LIST_CARD_TEXTS, page.listTexts)
  const cards = new Map((page.cards ?? []).map((card, index) => [
    typeof card.product === 'object' ? card.product?.id : card.product,
    { card, cardIndex: index },
  ] as const))
  const categories = (await optionalLines())?.categories ?? []
  const directory = categories.length ? <nav className={styles.directory} aria-label="Production line categories">
    <Link href="/production-lines/">Production Lines →</Link>
    {catalogLinks(categories.filter(c => !c.parent)).map(c => <Link key={c.href} href={c.href} data-parent={!c.depth}>{c.label}</Link>)}
  </nav> : null
  const lineImageRatio = pickRatio(page, 'listImage')
  return (
    <>
      {textStyles}
      <PageBanner
        breadcrumb={<Breadcrumbs label={ui.common.breadcrumb} items={[crumbHome(ui.common.home, L), crumbNav('/products/', settings.nav.products, 'products', L)]} />}
        title={{ text: texts.title, attrs: L(G, 'title') }}
        subtitle={{ text: texts.subtitle, attrs: L(G, 'subtitle') }}
      >
        {texts.intro ? (
          <p style={{ maxWidth: 820, whiteSpace: 'pre-line' }} {...L(G, 'intro')}>
            {texts.intro}
          </p>
        ) : null}
      </PageBanner>
      <Section>
        <ProductCategoryNav
          label={settings.nav.products}
          empty={
            <div className="lp-empty">
              <p {...L(G, 'listTexts.emptyText')}>{labels.emptyText}</p>
              <Link href="/contact/" className="lp-action" {...L(G, 'listTexts.emptyButton')}>
                {labels.emptyButton}
              </Link>
            </div>
          }
          groups={groupProducts(orderByListCards(products, cards)).map(({ value, products: entries }) => ({
            value,
            label: value === 'production-lines' ? labels.productionLines : labels.standaloneMachines,
            attrs: L(G, value === 'production-lines' ? 'listTexts.productionLines' : 'listTexts.standaloneMachines'),
            content: entries.length || (value === "production-lines" && directory) ? <>{value === "production-lines" && directory}{entries.map((product, index) => (
              <ProductListCard
                key={product.id}
                product={product}
                {...cards.get(product.id)}
                labels={labels}
                whatsapp={settings.whatsapp}
                whatsappTexts={settings.whatsappTexts}
                L={L}
                draft={draft}
                lineLayout={value === 'production-lines' ? {
                  ratio: lineImageRatio,
                  fit: page.listImageFit,
                  width: page.listImageWidth,
                  reverse: page.listImagePosition === 'right' || (page.listImagePosition === 'alternate' && index % 2 === 1),
                } : undefined}
              />
            ))}</> : null,
          }))}
        />
      </Section>
      <JsonLd data={breadcrumbJsonLd([{ name: ui.common.home, path: '/' }, { name: settings.nav.products, path: '/products/' }])} />
    </>
  )
}
