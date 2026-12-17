import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { exportBlogBundle, restoreBlogBundle } from '@/lib/server/blogBackupFiles'
import { localBlogFiles, type BlogFiles } from '@/lib/server/blogFiles'
import { runBlogCommand, saveBlogDraft, setBlogGrant, setBlogHomeVisibility, type BlogCommand } from '@/lib/server/blogFileWorkflow'
import { legacyMarkdown } from '@/lib/server/blogLegacyExport'
import { getBlogRedirect, publicVersions } from '@/lib/server/blogPublic'
import { verifyMarkdownImages } from '@/lib/server/blogReleaseChecks'
import { BlogRepository } from '@/lib/server/blogRepository'

const editor = { id: 1, admin: true, editor: true }
const publisher = { id: 2, admin: false, editor: false }
const validate = async () => {}
const input = { articleId: 'ART001', title: 'Initial', slug: 'initial', markdown: '# Initial', key: 'save-version-1' }

let directory: string
let files: BlogFiles
let repo: BlogRepository
let observer: BlogRepository

it('allows an empty public article state while rejecting writes without a configured store', async () => {
  const unconfigured = new BlogRepository(null)
  expect(publicVersions(await unconfigured.state())).toEqual([])
  await expect(saveBlogDraft(unconfigured, editor, input)).rejects.toMatchObject({
    status: 503,
    message: 'BLOG_STORAGE_NOT_CONFIGURED',
  })
})

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'jieke-blog-files-'))
  files = localBlogFiles(directory)
  repo = new BlogRepository(files)
  observer = new BlogRepository(localBlogFiles(directory))
})
afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

async function approved(fields = input) {
  await setBlogGrant(repo, editor, publisher.id, ['review', 'publish'], 'release-authority')
  const saved = await saveBlogDraft(repo, editor, fields)
  await runBlogCommand(repo, editor, { ...saved, action: 'submit', key: 'request-submit' }, validate)
  await runBlogCommand(repo, publisher, { ...saved, action: 'approve', key: 'request-approve' }, validate)
  return { ...saved, action: 'publish', key: 'request-publish' } as const
}

function failingHead(when: 'before' | 'after', failRead = false): BlogRepository {
  let failed = false
  return new BlogRepository({
    read: (path) => failed && failRead && path === 'current.json' ? Promise.reject(new Error('connection dropped')) : files.read(path),
    async write(path, text, etag) {
      if (path === 'current.json' && !failed) {
        if (when === 'after') await files.write(path, text, etag)
        failed = true
        throw new Error('connection dropped')
      }
      return files.write(path, text, etag)
    },
  })
}

describe('file-backed blog workflow', () => {
  it('preserves approved content across draft edits and protects the latest public version from earlier receipt replays', async () => {
    const publish = await approved()
    expect((await runBlogCommand(repo, publisher, publish, validate)).status).toBe('published')
    const next = await saveBlogDraft(repo, editor, { ...input, postId: publish.postId, versionId: publish.versionId, title: 'Updated',
      slug: 'updated', markdown: 'Updated version', key: 'save-version-2' })
    expect(publicVersions(await observer.state())[0].title).toBe('Initial')
    await expect(runBlogCommand(repo, publisher, { ...publish, key: 'expired-request' }, validate)).rejects.toThrow('VERSION_CONFLICT')
    await runBlogCommand(repo, editor, { ...next, action: 'submit', key: 'submit-second' }, validate)
    await runBlogCommand(repo, publisher, { ...next, action: 'approve', key: 'approve-second' }, validate)
    await runBlogCommand(repo, publisher, { ...next, action: 'publish', key: 'publish-second' }, validate)
    const replay = await runBlogCommand(observer, publisher, publish, validate)
    expect(replay.publishedVersionId).toBe(publish.versionId)
    const state = await observer.state()
    expect(publicVersions(state)[0].title).toBe('Updated')
    expect(state.slugClaims.initial).toBe(publish.postId)
    expect(state.events.filter((item) => item.status === 'published')).toHaveLength(2)
    await runBlogCommand(repo, publisher, { ...next, action: 'withdraw', key: 'withdraw-1', comments: 'Retire' }, validate)
    expect(publicVersions(await observer.state())).toHaveLength(0)
    expect((await observer.state()).articles[next.postId].versions).toHaveLength(2)
  })

  it('only features selected public articles, never drafts, and preserves the review history', async () => {
    const publish = await approved()
    const select = { postId: publish.postId, versionId: publish.versionId, showOnHome: true, key: 'home-select' }
    await expect(setBlogHomeVisibility(repo, editor, select)).rejects.toThrow('ARTICLE_NOT_PUBLIC')
    await runBlogCommand(repo, publisher, publish, validate)
    const released = await observer.state()
    expect(publicVersions(released, true)).toEqual([])
    await expect(setBlogHomeVisibility(repo, { ...editor, admin: false }, select)).rejects.toThrow('FORBIDDEN')
    await setBlogHomeVisibility(repo, editor, select)
    await expect(setBlogHomeVisibility(repo, editor, { ...select, showOnHome: false })).rejects.toThrow('REQUEST_KEY_CONFLICT')
    const next = await saveBlogDraft(repo, editor, { ...input, postId: publish.postId, versionId: publish.versionId,
      title: 'Not public', key: 'new-draft' })
    expect(publicVersions(await observer.state(), true)).toEqual(publicVersions(released))
    await expect(setBlogHomeVisibility(repo, publisher, { ...select, ...next, key: 'stale-home' })).rejects.toThrow('VERSION_CONFLICT')
    await setBlogHomeVisibility(repo, publisher, { ...select, showOnHome: false, key: 'home-hide' })
    await setBlogHomeVisibility(observer, editor, select)
    const hidden = await repo.state()
    expect(publicVersions(hidden, true)).toEqual([])
    expect(publicVersions(hidden)).toEqual(publicVersions(released))
    expect(hidden.events).toEqual(released.events)
    expect(hidden.articles[publish.postId].versions).toHaveLength(2)
    await setBlogHomeVisibility(repo, publisher, { ...select, key: 'home-again' })
    await runBlogCommand(repo, publisher, { ...next, action: 'withdraw', key: 'home-withdraw', comments: 'Retire' }, validate)
    expect(publicVersions(await observer.state(), true)).toEqual([])
    expect((await observer.state()).articles[publish.postId].showOnHome).toBe(false)
  })

  it('distinguishes failure before the conditional write from a successful write with a lost response', async () => {
    const publish = await approved()
    await expect(runBlogCommand(failingHead('before'), publisher, publish, validate)).rejects.toThrow('COMMIT_OUTCOME_UNKNOWN')
    expect(publicVersions(await observer.state())).toHaveLength(0)
    expect((await observer.state()).events.map((item) => item.status)).toEqual(['pending-review', 'approved'])
    await expect(runBlogCommand(failingHead('after', true), publisher, publish, validate)).rejects.toThrow('COMMIT_OUTCOME_UNKNOWN')
    expect(publicVersions(await observer.state())[0].slug).toBe('initial')
    expect((await runBlogCommand(observer, publisher, publish, validate)).status).toBe('published')
    expect((await observer.state()).events.map((item) => item.status)).toEqual(['pending-review', 'approved', 'published'])
    await expect(runBlogCommand(observer, publisher, { ...publish, comments: 'Different' }, validate)).rejects.toThrow('REQUEST_KEY_CONFLICT')
  })

  it('commits once when two independent writers publish with the same key, and denies unauthorized replays', async () => {
    const publish = await approved()
    const result = await Promise.all([runBlogCommand(repo, publisher, publish, validate), runBlogCommand(observer, publisher, publish, validate)])
    expect(result[0]).toEqual(result[1])
    expect((await observer.state()).events.filter((item) => item.status === 'published')).toHaveLength(1)
    await setBlogGrant(repo, editor, publisher.id, [], 'revoke-permission')
    await expect(runBlogCommand(observer, publisher, publish, validate)).rejects.toThrow('FORBIDDEN')
    await expect(runBlogCommand(observer, editor, publish, validate)).rejects.toThrow('FORBIDDEN')
  })

  it('rejects stale edits, competing slugs and publication without approval', async () => {
    const saved = await saveBlogDraft(repo, editor, input)
    await setBlogGrant(repo, editor, publisher.id, ['publish'], 'allow-publish')
    await expect(runBlogCommand(observer, publisher, { ...saved, action: 'publish', key: 'missing-approval' }, validate)).rejects.toThrow('APPROVED_SNAPSHOT_REQUIRED')
    await expect(saveBlogDraft(repo, editor, { ...input, articleId: 'ART002', key: 'duplicate-slug' })).rejects.toThrow('SLUG_CONFLICT')
    await expect(saveBlogDraft(repo, editor, { ...input, postId: saved.postId, key: 'missing-version' })).rejects.toThrow('VERSION_CONFLICT')
  })

  it('preserves approval and version evidence in a verified backup, and refuses to overwrite edits', async () => {
    const publish = await approved()
    await runBlogCommand(repo, publisher, publish, validate)
    const backup = await exportBlogBundle(observer)
    const restored = new BlogRepository(localBlogFiles(join(directory, 'restored')))
    const result = await restoreBlogBundle(restored, backup)
    expect(result).toMatchObject({ articles: 1, versions: 1, events: 3 })
    expect(await restored.body(backup.state.articles[publish.postId].versions[0].body)).toBe('# Initial')
    expect(publicVersions(await restored.state())).toEqual(publicVersions(backup.state))
    await saveBlogDraft(restored, editor, { ...input, postId: publish.postId, versionId: publish.versionId, markdown: 'Manual', key: 'manual-change' })
    expect(await restoreBlogBundle(restored, backup)).toEqual(result)
    const active = await restored.state()
    expect(await restored.body(active.articles[publish.postId].versions.at(-1)!.body)).toBe('Manual')
    backup.state.categories[1] = { id: 1, name: 'Other', slug: 'other', sortOrder: 1, description: '', enabled: false, allowIndexing: false, createdAt: '', updatedAt: '' }
    await expect(restoreBlogBundle(restored, backup)).rejects.toThrow('BLOG_DESTINATION_NOT_EMPTY')
  })

  it('requires manual topic confirmation and restricts authoring to staff with editorial access', async () => {
    await setBlogGrant(repo, editor, publisher.id, ['review'], 'allow-review')
    await expect(saveBlogDraft(repo, publisher, input)).rejects.toThrow('FORBIDDEN')
    const saved = await saveBlogDraft(repo, editor, { ...input, articleId: 'ART019' })
    await runBlogCommand(repo, editor, { ...saved, action: 'submit', key: 'topic-submit' }, validate)
    const review: BlogCommand = { ...saved, action: 'approve', key: 'topic-approve' }
    await expect(runBlogCommand(repo, publisher, review, validate)).rejects.toThrow('TOPIC_REVIEW_REQUIRED')
    expect((await runBlogCommand(repo, publisher, { ...review, topicConfirmed: true }, validate)).status).toBe('approved')
  })

  it('validates real Markdown image syntax and fails closed on unsupported legacy nodes', () => {
    expect(() => verifyMarkdownImages('![][photo]\n\n[photo]: /media/photo.png')).toThrow('INLINE_IMAGE_URL_OR_ALT_REQUIRED')
    expect(() => verifyMarkdownImages('![](/media/photo.png#decorative)\n\n![Machine](/media/machine.png)')).not.toThrow()
    expect(legacyMarkdown({ type: 'root', children: [{ type: 'paragraph', children: [{ type: 'text', text: 'Line * one' }] }] }, () => ({ url: '/' }))).toBe('Line \\* one')
    expect(() => legacyMarkdown({ type: 'unknown' }, () => ({ url: '/' }))).toThrow('Unsupported legacy Lexical node')
    expect(getBlogRedirect).toBeTypeOf('function')
  })
})

it('keeps file-backed typography in its approved version and separates subsequent draft changes', async () => {
  const typography = { title: { size: 40, sizeMobile: 24 }, excerpt: { color: '#123456' } }
  const fields = { ...input, typography }
  const publish = await approved(fields)
  await runBlogCommand(repo, publisher, publish, validate)
  await saveBlogDraft(repo, editor, { ...fields, postId: publish.postId, versionId: publish.versionId,
    typography: { title: { size: 48 } }, key: 'change-style-only' })
  const state = await observer.state()
  expect(publicVersions(state)[0].typography).toEqual(typography)
  expect(JSON.parse(state.events.find(event => event.status === 'approved')!.legacySnapshot!).typography).toEqual(typography)
  expect(state.articles[publish.postId].versions.at(-1)?.typography?.title?.size).toBe(48)
  const { blogTextAttrs, blogTextCss } = await import('@/lib/blogTypography')
  const selector = blogTextAttrs(typography.title)['data-ts']
  expect(selector).toBeTruthy()
  const css = blogTextCss(typography)
  expect(css).toContain(String(selector))
  expect(css).toContain('40px')
  expect(css).toContain('24px')
  expect(blogTextCss({ title: { color: 'invalid' } })).toBe('')
})
