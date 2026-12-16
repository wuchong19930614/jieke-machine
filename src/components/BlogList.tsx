import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPayloadClient } from '@/lib/payload'
import { blogCategoryPath, blogPath, getPublicBlogPosts, readBlog } from '@/lib/server/blogPublic'

export async function BlogList({ page, category }: { page: number; category?: { id: number; slug: string } }) {
  const payload = await getPayloadClient()
  const [posts, categories] = await Promise.all([
    getPublicBlogPosts(payload, category ? { category: category.id } : {}, 12, page),
    readBlog().then((state) => Object.values(state.categories).filter((item) => item.enabled)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id)),
  ])
  if (page > 1 && page > posts.totalPages) notFound()
  const path = category ? blogCategoryPath(category.slug) : blogPath()
  const pageURL = (number: number) => number === 1 ? path : path + '?page=' + number
  return <>
    <nav aria-label="Article categories">
      <ul><li><Link href={blogPath()}>All articles</Link></li>
        {categories.map((item) => <li key={item.id}><Link href={blogCategoryPath(item.slug)}>{item.name}</Link></li>)}
      </ul>
    </nav>
    {posts.docs.length ? <ul>{posts.docs.map((article) => (
      <li key={article.id}>
        <Link href={blogPath(article.slug)}>
          {typeof article.coverImage === 'object' && article.coverImage?.url &&
            <img src={article.coverImage.url} alt={article.coverAlt ?? ''} width={320} loading="lazy" />}
          <h2>{article.title}</h2>
        </Link>
        {article.excerpt && <p>{article.excerpt}</p>}
      </li>
    ))}</ul> : <p>No articles are available.</p>}
    {posts.totalPages > 1 && <nav aria-label="Article pages">
      {posts.hasPrevPage && <Link href={pageURL(page - 1)}>Previous</Link>}
      <span> Page {page} of {posts.totalPages} </span>
      {posts.hasNextPage && <Link href={pageURL(page + 1)}>Next</Link>}
    </nav>}
  </>
}

export function blogPageNumber(value?: string | string[]) {
  const text = typeof value === 'string' ? value : ''
  return /^[1-9][0-9]{0,4}$/.test(text) ? Number(text) : 1
}
