import { blogTextAttrs, blogTextCss } from '@/lib/blogTypography'
import type { BlogCategory } from '@/lib/server/blogRepository'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import styles from '@/app/(frontend)/blog/blog.module.css'
import { Breadcrumbs, PageBanner, Section } from '@/components/Section'
import { imageAlt } from '@/content/imageAlt'
import { getUiTexts } from '@/lib/data'
import { getPayloadClient } from '@/lib/payload'
import { blogCategoryPath, blogPath, getPublicBlogPosts, readBlog } from '@/lib/server/blogPublic'

export async function BlogList({ page, category }: { page: number; category?: BlogCategory }) {
  const payload = await getPayloadClient()
  const [ui, posts, categories] = await Promise.all([
    getUiTexts(false),
    getPublicBlogPosts(payload, category ? { category: category.id } : {}, 12, page),
    readBlog().then((state) => Object.values(state.categories).filter((item) => item.enabled)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.id - b.id)),
  ])
  if (page > 1 && page > posts.totalPages) notFound()
  const path = category ? blogCategoryPath(category.slug) : blogPath()
  const pageURL = (number: number) => number === 1 ? path : path + '?page=' + number
  return <>
    <style>{[...posts.docs, ...categories].map(item => blogTextCss(item.typography)).join('')}</style>
    <PageBanner
      breadcrumb={<Breadcrumbs label={ui.common.breadcrumb} items={[
        { href: '/', text: ui.common.home },
        { href: blogPath(), text: 'Articles' },
        ...(category ? [{ text: category.name, attrs: blogTextAttrs(category.typography?.name) }] : []),
      ]} />}
      title={{ text: category?.name ?? 'Articles', attrs: blogTextAttrs(category?.typography?.name) }}
      subtitle={{ text: category?.description, attrs: blogTextAttrs(category?.typography?.description) }}
    />
    <Section className={styles.list}>
      {categories.length > 0 && <nav className={styles.categories} aria-label="Article categories">
        <ul><li><Link href={blogPath()} aria-current={!category ? "page" : undefined}>All articles</Link></li>
          {categories.map((item) => <li key={item.id}><Link {...blogTextAttrs(item.typography?.name)} href={blogCategoryPath(item.slug)} aria-current={category?.id === item.id ? "page" : undefined}>{item.name}</Link></li>)}
        </ul>
      </nav>}
      {posts.docs.length ? <ul className={styles.grid}>{posts.docs.map((article) => (
        <li key={article.id}>
          <Link href={blogPath(article.slug)}>
            {typeof article.coverImage === 'object' && article.coverImage?.url &&
              <img src={article.coverImage.url} alt={imageAlt(article.coverImage, article.coverAlt)} width={320} loading="lazy" />}
            <h2 {...blogTextAttrs(article.typography?.title)}>{article.title}</h2>
          </Link>
          {article.excerpt && <p {...blogTextAttrs(article.typography?.excerpt)}>{article.excerpt}</p>}
        </li>
      ))}</ul> : <div className={styles.empty}>
        <svg width="44" height="44" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 6Q10 4 16 8Q22 4 29 6V26Q22 24 16 28Q10 24 3 26Z M16 8V28" />
          <path d="M7 12Q10 11 13 13M7 17Q10 16 13 18M19 13Q22 11 25 12M19 18Q22 16 25 17" />
        </svg>
        <p>No articles are available.</p>
      </div>}
      {posts.totalPages > 1 && <nav className={styles.pages} aria-label="Article pages">
        {posts.hasPrevPage && <Link href={pageURL(page - 1)}>Previous</Link>}
        <span> Page {page} of {posts.totalPages} </span>
        {posts.hasNextPage && <Link href={pageURL(page + 1)}>Next</Link>}
      </nav>}
    </Section>
  </>
}

export function blogPageNumber(value?: string | string[]) {
  const text = typeof value === 'string' ? value : ''
  return /^[1-9][0-9]{0,4}$/.test(text) ? Number(text) : 1
}
