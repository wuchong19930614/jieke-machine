import { blogTextAttrs, blogTextCss } from '@/lib/blogTypography'
import { cache } from 'react'
import { headers } from 'next/headers'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { preserveTextBreaks } from '@/lib/markdownBreaks'

import { imageAlt } from '@/content/imageAlt'
import { getSettings } from '@/lib/data'
import { getPayloadClient } from '@/lib/payload'
import { siteUrl } from '@/lib/previewPath'
import { buildMetadata, JsonLd } from '@/lib/seo'
import { blogActor, canReadBlog } from '@/lib/server/blogFileWorkflow'
import { blogCategoryPath, blogPath, getBlogArticle, getPublicBlogPosts, readBlog } from '@/lib/server/blogPublic'
import { checkStaff } from '@/lib/staffAuth'
import styles from '../blog.module.css'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }

const getArticle = cache(async (slug: string, preview: boolean) => {
  const payload = await getPayloadClient()
  if (preview) {
    const auth = await checkStaff(payload, new Headers(await headers()), ['admin', 'editor', 'developer', 'sales'])
    if (!auth.ok || !canReadBlog(await readBlog(), await blogActor(payload, Number(auth.user.id)))) return null
  }
  return getBlogArticle(payload, slug, preview)
})

export async function generateMetadata({ params, searchParams }: Props) {
  const preview = (await searchParams).preview === '1'
  const article = await getArticle((await params).slug, preview)
  if (!article) notFound()
  const cover = article.coverImage
  const metadata = buildMetadata({
    settings: await getSettings(false), path: blogPath(article.slug), pageName: article.title,
    description: article.excerpt, seo: article, image: cover ? { ...cover, alt: imageAlt(cover, article.coverAlt) } : null,
    noindex: preview,
  })
  return { ...metadata, openGraph: { ...metadata.openGraph, type: 'article', publishedTime: article.publishedAt, modifiedTime: article.updatedAt } }
}

export default async function BlogArticlePage({ params, searchParams }: Props) {
  const preview = (await searchParams).preview === '1'
  const article = await getArticle((await params).slug, preview)
  if (!article) notFound()
  const publisherName = preview ? '' : (await getSettings(false)).companyName
  const image = article.coverImage?.url
  const category = article.category ? (await readBlog()).categories[article.category] : null
  const ids = [...new Set(article.relatedArticles ?? [])].filter((id) => id !== article.id)
  const related = ids.length ? (await getPublicBlogPosts(await getPayloadClient(), { ids }, ids.length)).docs : []

  return <article className={'container ' + styles.article}>
    <style>{blogTextCss(article.typography) + blogTextCss(category?.typography) + related.map(item => blogTextCss(item.typography)).join('')}</style>
    <nav aria-label="Breadcrumb"><Link href={blogPath()}>Articles</Link>
      {category?.enabled && <> / <Link {...blogTextAttrs(category.typography?.name)} href={blogCategoryPath(category.slug)}>{category.name}</Link></>}
    </nav>
    <h1 {...blogTextAttrs(article.typography?.title)}>{article.title}</h1>
    {article.excerpt && <p {...blogTextAttrs(article.typography?.excerpt)}>{article.excerpt}</p>}
    {article.author && <p {...blogTextAttrs(article.typography?.author)}>{article.author}</p>}
    {article.publishedAt && <time dateTime={article.publishedAt}>{article.publishedAt.slice(0, 10)}</time>}
    {image && <img src={image} alt={imageAlt(article.coverImage, article.coverAlt)} />}
    <div className={styles.markdown} {...blogTextAttrs(article.typography?.markdown)}>
      <Markdown remarkPlugins={[remarkGfm, preserveTextBreaks]} skipHtml components={{
        img: ({ node: _, src, alt, ...props }) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img {...props} src={src} loading="lazy" alt={imageAlt({ url: typeof src === 'string' ? src : '', alt })} />
        ),
        table: ({ node: _, ...props }) => <div className={styles.table} tabIndex={0} role="region" aria-label="Article table"><table {...props} /></div>,
        a: ({ node: _, href, children, ...props }) => href && /^(?:https:\/\/|\/(?!\/))[^?#]+\.(?:mp4|webm)(?:[?#]|$)/i.test(href)
          ? <video controls preload="metadata" src={href} aria-label={typeof children === 'string' ? children : 'Article video'} />
          : <a href={href} {...props}>{children}</a>,
      }}>{article.markdown}</Markdown>
    </div>
    {article.products.length > 0 && <section><h2>Related equipment</h2><ul>
      {article.products.map((item) => <li key={item.id}><Link href={'/products/' + item.slug + '/'}>{item.name}</Link></li>)}
    </ul></section>}
    {related.length > 0 && <section><h2>Related articles</h2><ul>
      {related.map((item) => <li key={item.id}><Link {...blogTextAttrs(item.typography?.title)} href={blogPath(item.slug)}>{item.title}</Link></li>)}
    </ul></section>}
    {!preview && <JsonLd data={{
      '@context': 'https://schema.org', '@type': 'Article', headline: article.title,
      description: article.seoDescription || article.excerpt,
      publisher: publisherName ? { '@type': 'Organization', name: publisherName } : undefined,
      mainEntityOfPage: siteUrl() + blogPath(article.slug), datePublished: article.publishedAt,
      dateModified: article.updatedAt, image: image ? new URL(image, siteUrl()).href : undefined,
      author: article.author ? { '@type': 'Person', name: article.author } : undefined,
    }} />}
  </article>
}
