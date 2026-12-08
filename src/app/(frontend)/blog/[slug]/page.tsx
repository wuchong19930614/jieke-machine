import Link from 'next/link'
import { notFound } from 'next/navigation'

import { RichText } from '@/components/RichText'
import { getPayloadClient } from '@/lib/payload'
import { siteUrl } from '@/lib/previewPath'
import { JsonLd } from '@/lib/seo'
import { blogPath, getPublicBlogPost, getPublicBlogPosts } from '@/lib/server/blogPublic'

type Props = { params: Promise<{ slug: string }> }

export async function generateMetadata({ params }: Props) {
  const article = await getPublicBlogPost(await getPayloadClient(), (await params).slug)
  if (!article) notFound()
  return {
    title: article.seoTitle || article.title, description: article.seoDescription || article.excerpt || undefined,
    alternates: { canonical: siteUrl() + blogPath(article.slug) },
    robots: article.noindex ? { index: false, follow: true } : undefined,
  }
}

export default async function BlogArticlePage({ params }: Props) {
  const payload = await getPayloadClient()
  const article = await getPublicBlogPost(payload, (await params).slug)
  if (!article) notFound()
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
    <RichText data={article.content} />
    {primary && <p><Link href={'/products/' + primary.slug + '/'}>View related equipment</Link></p>}
    {related.length > 0 && <section><h2>Related articles</h2><ul>
      {related.map((item) => <li key={item.id}><Link href={blogPath(item.slug)}>{item.title}</Link></li>)}
    </ul></section>}
    <JsonLd data={{
      '@context': 'https://schema.org', '@type': 'Article', headline: article.title,
      mainEntityOfPage: siteUrl() + blogPath(article.slug), datePublished: article.publishedAt,
      dateModified: article.updatedAt, image: image ? new URL(image, siteUrl()).href : undefined,
      author: article.author ? { '@type': 'Person', name: article.author } : undefined,
    }} />
  </article>
}
