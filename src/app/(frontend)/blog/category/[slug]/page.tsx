import { notFound } from 'next/navigation'
import { BlogList, blogPageNumber } from '@/components/BlogList'

import { getSettings } from '@/lib/data'
import { buildMetadata } from '@/lib/seo'
import { blogCategoryCanIndex, blogCategoryPath, getPublicBlogCategory } from '@/lib/server/blogPublic'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string | string[] }> }

export async function generateMetadata({ params, searchParams }: Props) {
  const category = await getPublicBlogCategory((await params).slug)
  if (!category) notFound()
  const page = blogPageNumber((await searchParams).page)
  const title = (category.seoTitle || category.name) + (page > 1 ? ' – Page ' + page : '')
  return buildMetadata({
    settings: await getSettings(false), pageName: category.name, seo: { seoTitle: title },
    description: category.seoDescription || category.description,
    path: blogCategoryPath(category.slug) + (page > 1 ? '?page=' + page : ''),
    noindex: !(await blogCategoryCanIndex(category)),
  })
}

export default async function BlogCategoryPage({ params, searchParams }: Props) {
  const category = await getPublicBlogCategory((await params).slug)
  if (!category) notFound()
  return <section className="container">
    <h1>{category.name}</h1><p>{category.description}</p>
    <BlogList category={category} page={blogPageNumber((await searchParams).page)} />
  </section>
}
