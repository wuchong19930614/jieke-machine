import { notFound } from 'next/navigation'
import Link from 'next/link'
import { getProducts, getSettings } from '@/lib/data'
import { productCategory } from '@/lib/productCategories'
import { activeCategories, type Category } from '@/lib/productionLines'
import { publicLines, lineImages } from '@/lib/server/publicLines'
import { buildMetadata, breadcrumbJsonLd, JsonLd } from '@/lib/seo'
import { Section, Breadcrumbs } from './Section'
import { Img } from './Img'
import styles from './ProductionLines.module.css'

const root = '/production-lines/'
const url = (c?: Category) => (c ? root + c.slug + '/' : root)
async function resolvePage(slug?: string) {
  const catalog = await publicLines()
  const current = catalog?.categories.find((c) => c.slug === slug)
  if (!catalog?.categories.length || (slug && !current)) notFound()
  return { catalog, current }
}
export async function catalogMetadata(slug?: string) {
  const { current } = await resolvePage(slug)
  return buildMetadata({
    settings: await getSettings(false),
    path: url(current),
    pageName: current?.name ?? 'Production Lines',
    seo: current,
    description: current
      ? current.description || current.name
      : 'Explore food processing lines by product and processing method.',
  })
}
export async function LineDirectory({ slug }: { slug?: string }) {
  const { catalog, current } = await resolvePage(slug)
  const { categories, lines } = catalog
  const children = activeCategories(categories, current?.id)
  const [products, image] = await Promise.all([getProducts(false), lineImages(children.map((c) => c.image))])
  const associated = (c: Category) =>
    products.filter((p) => productCategory(p.category).value === 'production-lines' && lines[p.id]?.category === c.id)
  const groups = current ? [current] : categories.filter((c) => !c.parent)
  const path: Category[] = []
  for (let node = current; node;) {
    path.unshift(node)
    const parent = node.parent
    node = categories.find((c) => c.id === parent)
  }
  const crumbs = [
    { name: 'Home', path: '/' },
    { name: 'Production Lines', path: root },
    ...path.map((c) => ({ name: c.name, path: url(c) })),
  ]
  return (
    <Section>
      <Breadcrumbs
        label="Breadcrumb"
        items={crumbs.map((x, i) => ({ text: x.name, href: i < crumbs.length - 1 ? x.path : undefined }))}
      />
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <h1>{current?.name ?? 'Production Lines'}</h1>
      {current?.description && <p>{current.description}</p>}
      {groups.map((group) => (
        <div key={group.id} className={styles.group}>
          {!current && (
            <>
              <h2>
                <Link href={url(group)}>{group.name}</Link>
              </h2>
              {group.description && <p className={styles.description}>{group.description}</p>}
            </>
          )}
          <div className={styles.grid}>
            {associated(group).map((p) => (
              <Link key={p.id} className={styles.card} href={'/products/' + p.slug + '/'}>
                <Img media={p.listImage || p.heroImage} sizes="(max-width: 720px) 100vw, 33vw" ratio="16/9" />
                <strong>{p.name}</strong>
                {p.listSummary && <p>{p.listSummary}</p>}
              </Link>
            ))}
          </div>
          <div className={styles.grid}>
            {activeCategories(children, group.id).map((c) => {
              const items = associated(c)
              const parent = categories.find((a) => a.id === c.parent)
              const photo = image(c.image) ?? items[0]?.listImage ?? items[0]?.heroImage
              return (
                <article className={styles.card} key={c.id}>
                  {parent && <small>{parent.name}</small>}
                  <Link href={url(c)}>
                    {photo && <Img media={photo} ratio="16/9" sizes="(max-width: 720px) 100vw, 33vw" />}
                    <h2>{c.name}</h2>
                  </Link>
                  {c.description && <p>{c.description}</p>}
                  {items.map((p) => (
                    <Link className={styles.link} key={p.id} href={'/products/' + p.slug + '/'}>
                      {p.name} →
                    </Link>
                  ))}
                </article>
              )
            })}
          </div>
        </div>
      ))}
    </Section>
  )
}
