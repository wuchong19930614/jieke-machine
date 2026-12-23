import type { CSSProperties } from 'react'
import { listRoots, groupFor, groupAnchor, otherKey, machineKey, listGroup, hiddenText } from '@/lib/listGroups'
import styles from '@/components/ListGrid.module.css'
import type { Metadata } from 'next'
import { optionalLines } from '@/lib/server/publicLines'
import Link from 'next/link'

import { GroupLinks, ProductCategoryNav } from '@/components/client/ProductCategoryNav'
import { Img, mediaOf } from '@/components/Img'
import { productCopy } from '@/content/productSeo'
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

  const labels = withDefaults(PRODUCT_LIST_CARD_TEXTS, page.listTexts)
  const cards = new Map((page.cards ?? []).map((card, index) => [
    typeof card.product === 'object' ? card.product?.id : card.product,
    { card, cardIndex: index },
  ] as const))
  const catalog = await optionalLines()
  const stored = page.listTexts?.productionLinesStyle
  const roots = listRoots(catalog?.categories ?? [], stored)
  const other = listGroup(otherKey, labels.productionLines, '', stored)
  const machines = listGroup(machineKey, labels.standaloneMachines, '', stored)
  const sections = Object.fromEntries([...roots, other, machines].map(g => [g.key, g]))
  const textStyles = textStyleSheet(G, { ...page, sections })
  const tabs = groupProducts(orderByListCards(products, cards))
  const grouped = new Map<string, typeof products>()
  for (const product of tabs[0].products) {
    const key = groupFor(product, catalog)
    const rows = grouped.get(key) ?? []
    rows.push(product)
    grouped.set(key, rows)
  }
  grouped.set(machineKey, tabs[1].products)
  const renderGroup = (group: typeof other) => {
    const rows = grouped.get(group.key) ?? []
    const path = 'sections.' + group.key
    return <div className={styles.group} key={group.key} id={group.key === machineKey ? undefined : groupAnchor(group.key)}>
      {!group.titleHidden && <h2 {...L(G, path + '.title')}>{group.title}</h2>}
      {!group.descriptionHidden && group.description && <p {...L(G, path + '.description')}>{group.description}</p>}
      {rows.length ? <div className={styles.grid} style={{ '--count': group.columns } as CSSProperties}>
        {rows.map(product => {
          const entry = cards.get(product.id)
          const card = entry?.card
          const attrs = (key: string) => entry ? L(G, 'cards.' + entry.cardIndex + '.' + key) : {}
          const title = card?.title?.trim() || product.name
          const summary = card?.summary?.trim() || product.listSummary || productCopy(product.slug, product.name)?.summary
          const image = mediaOf(card?.image) || mediaOf(product.listImage) || mediaOf(product.heroImage)
          return <Link key={product.id} href={'/products/' + product.slug + '/'} className={styles.card} aria-label={title}>
            {image && <Img media={image} ratio="16/9" fit="cover" sizes={`(max-width:640px) 100vw, (max-width:900px) 50vw, ${Math.ceil(100 / (group.columns ?? 3))}vw`} attrs={attrs('image')} />}
            <div className={styles.body}>
              {summary && !hiddenText(card?.summaryStyle) && <p {...attrs('summary')}>{summary}</p>}
              {!hiddenText(card?.titleStyle) && <h3 {...attrs('title')}>{title}</h3>}
            </div>
          </Link>
        })}
      </div> : <p {...L(G,'listTexts.emptyText')}>{labels.emptyText}</p>}
    </div>
  }
  return (
    <>
      {textStyles}
      <Section className={styles.page}>
      <PageBanner
        breadcrumb={<Breadcrumbs label={ui.common.breadcrumb} items={[crumbHome(ui.common.home, L), crumbNav('/products/', settings.nav.products, 'products', L)]} />}
        title={{ text: texts.title, attrs: L(G, 'title') }}
        subtitle={{ text: texts.subtitle === labels.productionLines ? null : texts.subtitle, attrs: L(G, 'subtitle') }}
      >
        {texts.intro ? (
          <p style={{ whiteSpace: 'pre-line' }} {...L(G, 'intro')}>
            {texts.intro}
          </p>
        ) : null}
      </PageBanner>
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
          groups={tabs.map(({ value, products: entries }) => ({
            value,
            label: value === 'production-lines' ? labels.productionLines : labels.standaloneMachines,
            attrs: L(G, value === 'production-lines' ? 'listTexts.productionLines' : 'listTexts.standaloneMachines'),
            content: value === otherKey ? (roots.length || entries.length ? <>
              {!!roots.length && <GroupLinks links={roots.map(({ key, title }) => ({ key, title }))} label={labels.productionLines} />}
              {roots.map(renderGroup)}
              {!!grouped.get(otherKey)?.length && renderGroup(other)}
            </> : null) : entries.length ? renderGroup(machines) : null,
          }))}
        />
      </Section>
      <JsonLd data={breadcrumbJsonLd([{ name: ui.common.home, path: '/' }, { name: settings.nav.products, path: '/products/' }])} />
    </>
  )
}
