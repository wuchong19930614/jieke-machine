import { notFound } from 'next/navigation'
import { BlogList, blogPageNumber } from '@/components/BlogList'
import { getPayloadClient } from '@/lib/payload'
import { siteUrl } from '@/lib/previewPath'
import { blogCategoryCanIndex, blogCategoryPath, getPublicBlogCategory } from '@/lib/server/blogPublic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string | string[] }> }

export async function generateMetadata({ params, searchParams }: Props) {
  const payload = await getPayloadClient()
  const category = await getPublicBlogCategory(payload, (await params).slug)
  if (!category) notFound()
  const page = blogPageNumber((await searchParams).page)
  return {
    title: category.seoTitle || category.name,
    description: category.seoDescription || category.description,
    alternates: { canonical: siteUrl() + blogCategoryPath(category.slug) + (page > 1 ? '?page=' + page : '') },
    robots: await blogCategoryCanIndex(payload, category) ? undefined : { index: false, follow: true },
  }
}

export default async function BlogCategoryPage({ params, searchParams }: Props) {
  const category = await getPublicBlogCategory(await getPayloadClient(), (await params).slug)
  if (!category) notFound()
  return <section className="container">
    <h1>{category.name}</h1><p>{category.description}</p>
    <BlogList category={category} page={blogPageNumber((await searchParams).page)} />
  </section>
}
