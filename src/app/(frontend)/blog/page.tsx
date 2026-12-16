import { BlogList, blogPageNumber } from '@/components/BlogList'
import { getSettings } from '@/lib/data'
import { buildMetadata } from '@/lib/seo'
import { publicVersions, readBlog } from '@/lib/server/blogPublic'

type Props = { searchParams: Promise<{ page?: string | string[] }> }

export async function generateMetadata({ searchParams }: Props) {
  const page = blogPageNumber((await searchParams).page)
  const hasIndexableArticles = publicVersions(await readBlog()).some((post) => !post.noindex)
  return buildMetadata({
    settings: await getSettings(false),
    pageName: page > 1 ? 'Articles – Page ' + page : 'Articles',
    description: 'JIEKE articles on choosing equipment, planning processing steps and preparing a project brief for a food production line.',
    path: '/blog/' + (page > 1 ? '?page=' + page : ''),
    noindex: !hasIndexableArticles,
  })
}

export default async function BlogPage({ searchParams }: Props) {
  const page = blogPageNumber((await searchParams).page)
  return <section className="container"><h1>Articles</h1><BlogList page={page} /></section>
}
