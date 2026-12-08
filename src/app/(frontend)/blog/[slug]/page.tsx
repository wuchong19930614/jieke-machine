import { cache } from 'react'
import { draftMode, headers } from 'next/headers'
import { createLocalReq } from 'payload'
import { blogWriter } from '@/lib/server/blogAccess'
import { checkStaff } from '@/lib/staffAuth'
import { getSettings } from '@/lib/data'
import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RichText } from '@/components/RichText'
import { getPayloadClient } from '@/lib/payload'
import { siteUrl } from '@/lib/previewPath'
import { buildMetadata, JsonLd } from '@/lib/seo'
import { blogPath, getPublicBlogPost, getPublicBlogPosts } from '@/lib/server/blogPublic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ preview?: string }> }

const getArticle = cache(async (slug: string, preview: boolean) => {
  const payload = await getPayloadClient()
  if (!preview) return getPublicBlogPost(payload, slug)
  if (!(await draftMode()).isEnabled) return null
  const requestHeaders = new Headers(await headers())
  if (!(await checkStaff(payload, requestHeaders, ['admin', 'editor'])).ok) return null
  const { user } = await payload.auth({ headers: requestHeaders })
  const req = await createLocalReq({ user: user ?? undefined }, payload)
  if (!await blogWriter({ req })) return null
  const { docs: [article] } = await payload.find({
    collection: 'blog-posts', draft: true, depth: 1, where: { slug: { equals: slug } }, limit: 1, req, overrideAccess: false,
  })
  return article ?? null
})

export async function generateMetadata({ params, searchParams }: Props) {
  const preview = (await searchParams).preview === '1'
  const article = await getArticle((await params).slug, preview)
  if (!article) notFound()
  const cover = typeof article.coverImage === 'object' ? article.coverImage : null
  const metadata = buildMetadata({
    settings: await getSettings(false), path: blogPath(article.slug), pageName: article.title,
    description: article.excerpt, seo: article, image: cover ? { ...cover, alt: article.coverAlt || cover.alt } : null,
    noindex: preview,
  })
  return { ...metadata, openGraph: { ...metadata.openGraph, type: 'article' } }
}

export default async function BlogArticlePage({ params, searchParams }: Props) {
  const payload = await getPayloadClient()
  const preview = (await searchParams).preview === '1'
  const article = await getArticle((await params).slug, preview)
  if (!article) notFound()
  const publisherName = preview ? '' : (await getSettings(false)).companyName
  const image = typeof article.coverImage === 'object' ? article.coverImage?.url : undefined
  const product = typeof article.primaryProduct === 'object' ? article.primaryProduct : null
  const primary = product?._status === 'published' && product.slug ? product : null
  const relatedIDs = [...new Set((article.relatedArticles ?? []).map((item) => typeof item === 'object' ? item.id : item))]
    .filter((id) => id !== article.id)
  const related = relatedIDs.length ? (await getPublicBlogPosts(payload, { id: { in: relatedIDs } }, relatedIDs.length)).docs : []

  return <article className="container">
    <nav aria-label="Breadcrumb"><Link href="/blog/">Articles</Link></nav>
    <h1>{article.title}</h1>
    {article.author && <p>{article.author}</p>}
    {article.publishedAt && <time dateTime={article.publishedAt}>{article.publishedAt.slice(0, 10)}</time>}
    {image && <img src={image} alt={article.coverAlt ?? ''} />}
    <RichText data={article.content} articleImages />
    {primary && <p><Link href={'/products/' + primary.slug + '/'}>View related equipment</Link></p>}
    {related.length > 0 && <section><h2>Related articles</h2><ul>
      {related.map((item) => <li key={item.id}><Link href={blogPath(item.slug)}>{item.title}</Link></li>)}
    </ul></section>}
    {!preview && <JsonLd data={{
      '@context': 'https://schema.org', '@type': 'Article', headline: article.title,
      description: article.seoDescription || article.excerpt || undefined,
      publisher: publisherName ? { '@type': 'Organization', name: publisherName } : undefined,
      mainEntityOfPage: siteUrl() + blogPath(article.slug), datePublished: article.publishedAt,
      dateModified: article.updatedAt, image: image ? new URL(image, siteUrl()).href : undefined,
      author: article.author ? { '@type': 'Person', name: article.author } : undefined,
    }} />}
  </article>
}
