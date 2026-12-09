import { readFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it } from 'vitest'
import { snapshotBlogVersion } from '@/lib/blogEditorial'
import { exportLegacyBlog } from '@/lib/server/blogLegacyExport'
import { exportBlogBundle, restoreBlogBundle } from '@/lib/server/blogBackupFiles'
import { BlogRepository } from '@/lib/server/blogRepository'
import { localBlogFiles } from '@/lib/server/blogFiles'

it('transfers real legacy table shapes with published and draft versions, relations, reviews, permissions and receipts', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'jieke-blog-legacy-'))
  const filename = join(directory, 'legacy.sqlite')
  const db = new DatabaseSync(filename, { enableForeignKeyConstraints: false })
  try {
    const base = new URL('../src/migrations/legacy-blog/', import.meta.url)
    for (const file of ['20261208_023222_blog_collections.ts', '20261208_023537_blog_review.ts', '20261208_023800_blog_editorial_receipts.ts']) {
      const code = await readFile(new URL(file, base), 'utf8')
      const delimiter = String.fromCharCode(96)
      const escaped = '\\' + delimiter
      const protectedCode = code.replaceAll(escaped, '"')
      for (const command of protectedCode.split(delimiter)) {
        if (/^CREATE TABLE "?(blog_\w+|_blog_posts_v\w*|product_page_cms_mapping|users_blog_permissions)"?\s*\(/.test(command)) db.exec(command)
      }
    }
    db.exec("INSERT INTO blog_categories(id,name,slug,description,enabled,allow_indexing) VALUES(2,'Category','test-category','Intro',1,1)")
    const content = { root: { type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Legacy body', format: 1 }] }] } }
    const row = ['ART001', 'Legacy title', 'legacy-title', 'P001', 'CAT001', 4, 2, JSON.stringify(content)]
    db.prepare("INSERT INTO blog_posts(id, article_id,title,slug,product_id,target_page_id,primary_product_id,category_id,content,_status) VALUES(7,?,?,?,?,?,?,?,?,'published')").run(...row)
    const insert = db.prepare('INSERT INTO _blog_posts_v(id, parent_id,version_article_id,version_title,version_slug,version_product_id,version_target_page_id,version_primary_product_id,version_category_id,version_content,version__status) VALUES (?,7,?,?,?,?,?,?,?,?,?)')
    insert.run(20, ...row, 'draft')
    insert.run(21, ...row, 'published')
    insert.run(22, ...row.map((item, index) => index === 1 ? 'Latest draft' : item), 'draft')
    for (const versionId of [20, 21, 22]) {
      db.prepare("INSERT INTO _blog_posts_v_rels(parent_id,path,products_id) VALUES (?,'version.relatedProducts',5)").run(versionId)
    }
    const published = { articleId: 'ART001', title: 'Legacy title', slug: 'legacy-title', productId: 'P001',
      targetPageId: 'CAT001', content, category: 2, primaryProduct: 4, relatedProducts: [5] }
    const evidence = snapshotBlogVersion(published)
    const event = db.prepare("INSERT INTO blog_version_events(article_id,article_code,version_id,review_status,actor_id,content_hash,snapshot,published_version_id) VALUES(7,'ART001',20,?,9,?,?,?)")
    event.run('approved', evidence.contentHash, evidence.snapshot, null)
    event.run('published', evidence.contentHash, evidence.snapshot, 21)
    db.exec("INSERT INTO blog_slug_claims(slug,article_id,status) VALUES('legacy-redirect','ART001','historical'),('legacy-title','ART001','current')")
    db.exec("INSERT INTO users_blog_permissions(\"order\",parent_id,value) VALUES(0,9,'publish')")
    db.exec("INSERT INTO product_page_cms_mapping(product_id,planning_product,page_id,product_name,status) VALUES(4,'P001','CAT001','Equipment','verified')")
    db.prepare("INSERT INTO blog_editorial_receipts VALUES(9,'publish','original-request',?,?)").run(
      JSON.stringify([7, 20, '', false]), JSON.stringify({ postId: 7, versionId: 20, publishedVersionId: 21, status: 'published' }),
    )

    const source = exportLegacyBlog(filename)
    const destination = new BlogRepository(localBlogFiles(join(directory, 'target')))
    expect(await restoreBlogBundle(destination, source)).toEqual({ articles: 1, categories: 1, versions: 3, events: 2 })
    const copy = await exportBlogBundle(destination)
    expect(copy.state.articles[7]).toMatchObject({ publicVersion: 21 })
    expect(copy.state.articles[7].versions.map(({ id, title }) => [id, title])).toEqual([[20, 'Legacy title'], [21, 'Legacy title'], [22, 'Latest draft']])
    expect(copy.state.articles[7].versions[1].relatedProducts).toEqual([5])
    expect(copy.bodies[copy.state.articles[7].versions[1].body]).toBe('**Legacy body**')
    expect(copy.state.events[0].legacySnapshot).toBe(evidence.snapshot)
    expect(copy.state.slugClaims['legacy-redirect']).toBe(7)
    expect(copy.state.grants[9]).toEqual(['publish'])
    expect(copy.state.mapping.P001).toBe(4)
    expect(copy.state.receipts['9:publish:original-request'].result).toMatchObject({ publishedVersionId: 21 })
  } finally {
    db.close()
    await rm(directory, { recursive: true, force: true })
  }
})
