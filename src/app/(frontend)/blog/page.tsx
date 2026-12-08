import { BlogList, blogPageNumber } from '@/components/BlogList'
import { siteUrl } from '@/lib/previewPath'
import { publicVersions, readBlog } from '@/lib/server/blogPublic'

type Props = { searchParams: Promise<{ page?: string | string[] }> }

export async function generateMetadata({ searchParams }: Props) {
  const page = blogPageNumber((await searchParams).page)
  const hasIndexableArticles = publicVersions(await readBlog()).some((post) => !post.noindex)
  return {
    title: 'Articles',
    alternates: { canonical: siteUrl() + '/blog/' + (page > 1 ? '?page=' + page : '') },
    robots: hasIndexableArticles ? undefined : { index: false, follow: true },
  }
}

export default async function BlogPage({ searchParams }: Props) {
  const page = blogPageNumber((await searchParams).page)
  return <section className="container"><h1>Articles</h1><BlogList page={page} /></section>
}
