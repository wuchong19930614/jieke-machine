'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { imageAlt } from '@/content/imageAlt'
import type { BlogActor, Draft } from '@/lib/server/blogFileWorkflow'
import type { BlogArticle, BlogCategory, BlogEvent, BlogPermission, BlogVersion } from '@/lib/server/blogRepository'

import { FileTextStyle } from '@/admin/components/TextStyleField'
import type { ArticleText } from '@/lib/blogTypography'

import styles from './BlogEditor.module.css'

type Option = { id: number; name?: string; email?: string; filename?: string; url?: string; alt?: string; mimeType?: string; usage?: string }
type Index = {
  actor: BlogActor; grants: Record<string, BlogPermission[]>; users?: Option[]; products: Option[]; media: Option[]
  articles: { id: number; current: BlogVersion; publicVersion?: number }[]; categories: BlogCategory[]
}
type Entry = { post: BlogArticle; version: BlogVersion; markdown: string; events: BlogEvent[] }


const visibleArticleFields = [['title', '标题'], ['excerpt', '摘要'], ['author', '作者']] as const
const articleSettings = [
  ['articleId', '文章 ID（ART001–ART045）'], ['slug', 'Slug'], ['seoTitle', 'SEO Title'],
  ['seoDescription', 'Meta Description'], ['focusKeyword', '目标关键词'],
] as const
type DraftTextKey = (typeof visibleArticleFields)[number][0] | (typeof articleSettings)[number][0] | 'coverAlt'

const actions = { submit: '提交审核', approve: '批准此版本', reject: '驳回', publish: '发布此版本', withdraw: '下架公开版本' } as const
const emptyDraft = (): Omit<Draft, 'key'> => ({ articleId: '', title: '', slug: '', markdown: '' })

async function api<T>(query = '', payload?: object): Promise<T> {
  const response = await fetch('/api/blog/editorial' + query, payload ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  } : { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.code ?? 'EDITORIAL_REQUEST_FAILED')
  return body
}

const pendingStorage = 'jieke-blog-editorial-pending'

async function operationKey(payload: object) {
  const data = new TextEncoder().encode(JSON.stringify(payload))
  const hash = await crypto.subtle.digest('SHA-256', data)
  const signature = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, '0')).join('')
  const slot = pendingStorage + ':' + signature
  const key = sessionStorage.getItem(slot) ?? crypto.randomUUID()
  sessionStorage.setItem(slot, key)
  return { key, slot }
}

export function BlogEditor() {
  const [index, setIndex] = useState<Index>()
  const [entry, setEntry] = useState<Entry>()
  const [draft, setDraft] = useState(emptyDraft)
  const [comments, setComments] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [category, setCategory] = useState<Partial<BlogCategory>>({})
  const [issue, setIssue] = useState('')
  const [busy, setBusy] = useState(false)

  function refresh() { return api<Index>().then(setIndex) }
  useEffect(() => { void api<Index>().then(setIndex, (error: Error) => setIssue(error.message)) }, [])

  async function load(postId: number, versionId?: number) {
    const details = await api<Entry>('?postId=' + postId + (versionId ? '&versionId=' + versionId : ''))
    const { id, body: _, createdAt: _created, legacy: _legacy, productId: _product, targetPageId: _target, ...fields } = details.version
    setEntry(details)
    setDraft({ ...fields, markdown: details.markdown, postId, versionId: id })
  }

  async function run(operation: () => Promise<void>) {
    setBusy(true)
    setIssue('')
    try { await operation() } catch (error) { setIssue(error instanceof Error ? error.message : '操作失败') }
    finally { setBusy(false) }
  }

  async function mutate<T>(payload: object) {
    const { key, slot } = await operationKey(payload)
    const result = await api<T>('', { ...payload, key })
    sessionStorage.removeItem(slot)
    return result
  }

  const latest = entry?.post.versions.at(-1)?.id
  const historical = Boolean(entry && entry.version.id !== latest)
  const review = entry?.events.filter((item) => item.versionId === latest && item.status !== 'withdrawn').at(-1)
  const grant = index?.grants[index.actor.id] ?? []
  const product = entry?.version.productId ?? ''
  const edits = index?.actor.editor && !historical
  const selectedMedia = index?.media.filter((item) => item.url && item.mimeType?.startsWith('image/')) ?? []

  function save(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      const result = await mutate<{ postId: number }>({ action: 'save', ...draft })
      await Promise.all([load(result.postId), refresh()])
    })
  }

  function toggleHome(showOnHome: boolean) {
    if (!entry?.post.publicVersion) return
    const { id: postId, publicVersion: versionId } = entry.post
    void run(async () => {
      await mutate({ action: 'home', postId, versionId, showOnHome })
      // A retried command may return an old receipt. Read the current article without resetting the draft.
      const { post } = await api<Entry>('?postId=' + postId)
      setEntry({ ...entry, post })
    })
  }

  function command(action: keyof typeof actions) {
    if (!entry || !latest) return
    void run(async () => {
      await mutate({ action, postId: entry.post.id, versionId: latest, comments, topicConfirmed: confirmed })
      setComments('')
      setConfirmed(false)
      await Promise.all([load(entry.post.id), refresh()])
    })
  }

  function relationship(field: 'coverImage' | 'category' | 'primaryProduct', label: string, choices: Option[]) {
    const current = draft[field]
    return <label>{label}<select value={current ?? ''} onChange={(event) => {
      const value = Number(event.target.value) || undefined
      if (field === 'coverImage') {
        setDraft({ ...draft, coverImage: value, coverAlt: imageAlt(choices.find((item) => item.id === value)) })
      } else setDraft({ ...draft, [field]: value })
    }}>
      <option value="">请选择</option>
      {current && !choices.some((item) => item.id === current) && <option value={current}>#{current}</option>}
      {choices.map((entry) => <option key={entry.id} value={entry.id}>{entry.name || entry.filename || entry.id}</option>)}
    </select></label>
  }

  function relationships(field: 'relatedArticles' | 'relatedProducts', label: string, choices: Option[]) {
    const current = draft[field] ?? []
    return <label>{label}<select multiple value={current.map(String)} onChange={(event) => setDraft({ ...draft, [field]: Array.from(event.target.selectedOptions, (item) => Number(item.value)) })}>
      {choices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
  }

  const articleStyle = (key: ArticleText, label: string) => (
    <FileTextStyle path={key} target={label} value={draft.typography?.[key]} onChange={value => setDraft(current => {
      const typography = { ...current.typography }
      if (value) typography[key] = value
      else delete typography[key]
      return { ...current, typography }
    })} />
  )
  const draftTextInput = ([name, label]: readonly [DraftTextKey, string]) => (
    <label key={name}>
      {label}
      <input value={draft[name] ?? ''} required={name === 'articleId' || name === 'title' || name === 'slug'}
        readOnly={name === 'articleId' && Boolean(entry)} onChange={(event) => setDraft({ ...draft, [name]: event.target.value })} />
    </label>
  )

  return <main className={styles.editor}>
    <h1>文章管理</h1>
    {issue && <p role="alert">{issue === 'COMMIT_OUTCOME_UNKNOWN' ? '暂时无法确认是否提交成功。请保留原填写内容，重新点击同一个操作。' : issue}</p>}
    {!index && !issue && <p role="status">正在加载…</p>}
    {index && <>
      <div className={styles.toolbar}>
        <label>文章<select value={entry?.post.id ?? ''} disabled={busy} onChange={(event) => {
          const id = Number(event.target.value)
          if (id) void run(() => load(id))
          else { setEntry(undefined); setDraft(emptyDraft()); setComments(''); setConfirmed(false) }
        }}><option value="">新文章</option>{index.articles.map(({ id, current }) => <option key={id} value={id}>{current.articleId} · {current.title}</option>)}</select></label>
        {entry && <label>版本<select disabled={busy} value={entry.version.id} onChange={(event) => void run(() => load(entry.post.id, Number(event.target.value)))}>
          {[...entry.post.versions].reverse().map((version) => <option value={version.id} key={version.id}>#{version.id} · {version.createdAt.slice(0, 16)}{version.id === latest ? ' · 最新' : ''}{version.id === entry.post.publicVersion ? ' · 公开' : ''}</option>)}
        </select></label>}
        {entry && !historical && <a href={'/blog/' + entry.version.slug + '/?preview=1'} target="_blank" rel="noreferrer">预览最新草稿</a>}
      </div>
      {entry && !historical && <label>
        <input type="checkbox" checked={Boolean(entry.post.publicVersion && entry.post.showOnHome)}
          disabled={busy || !entry.post.publicVersion || !(index.actor.admin || grant.includes('publish'))}
          onChange={(event) => toggleHome(event.target.checked)} /> 展示到首页
        <small> · {!entry.post.publicVersion ? '文章发布后可勾选' : !(index.actor.admin || grant.includes('publish'))
          ? '仅管理员和发布人员可调整'
          : '立即生效，仅同步公开版本 #' + entry.post.publicVersion + '，不影响文章列表'}</small>
      </label>}
      {(entry || index.actor.editor) && <form onSubmit={save}>
        <fieldset disabled={!edits || busy}>
          <legend>{historical ? '历史版本' : '文章内容'}</legend>
          <div className={styles.grid}>
            {visibleArticleFields.map(([key, label]) => <div key={key}>{draftTextInput([key, label])}{articleStyle(key, label)}</div>)}
            {relationship('category', '分类', index.categories)}
            {relationship('coverImage', '封面图片', selectedMedia.filter((item) => item.usage !== 'decorative'))}
            {draftTextInput(['coverAlt', '封面 ALT'])}
          </div>
          <label>Markdown 正文<textarea rows={18} value={draft.markdown} onChange={(event) => setDraft({ ...draft, markdown: event.target.value })} /></label>
          {articleStyle('markdown', '正文')}
          <label>插入媒体库图片<select value="" onChange={(event) => {
            const item = selectedMedia.find((asset) => asset.id === Number(event.target.value))
            if (!item?.url) return
            const alt = imageAlt(item).replace(/[\\[\]]/g, '\\$&')
            const url = item.usage === 'decorative' ? item.url.split('#')[0] + '#decorative' : item.url
            setDraft({ ...draft, markdown: draft.markdown + '\n\n![' + alt + '](<' + url + '>)\n' })
          }}><option value="">选择图片</option>{selectedMedia.map((item) => <option key={item.id} value={item.id}>{item.filename}</option>)}</select></label>
          <div className={styles.grid}>
            {relationship('primaryProduct', product ? '主关联产品 · ' + product : '主关联产品', index.products)}
            {relationships('relatedProducts', '相关产品', index.products)}
            {relationships('relatedArticles', '相关文章', index.articles.filter((item) => item.id !== draft.postId).map((item) => ({ id: item.id, name: item.current.title })))}
          </div>
          <h3>网址与搜索设置</h3>
          <div className={styles.grid}>
            {articleSettings.map(draftTextInput)}
            <label>辅助关键词（每行一个）<textarea value={draft.supportingKeywords?.map((item) => item.keyword).join('\n') ?? ''} onChange={(event) => setDraft({ ...draft, supportingKeywords: event.target.value.split('\n').map((keyword) => ({ keyword })) })} /></label>
          </div>
          <label><input type="checkbox" checked={draft.noindex ?? false} onChange={(event) => setDraft({ ...draft, noindex: event.target.checked })} /> 禁止此文章收录</label>
          <button type="submit">保存为新草稿版本</button>
        </fieldset>
      </form>}
      {entry && <section>
        <h2>审核和发布记录</h2>
        {!historical && <fieldset disabled={busy}>
          <legend>最新版本 #{latest} · {review?.status ?? 'draft'}</legend>
          <label>审核意见或下架原因<textarea value={comments} onChange={(event) => setComments(event.target.value)} /></label>
          {/^ART02[01]$|^ART019$/.test(entry.version.articleId) && <label><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /> 已人工核对选题</label>}
          <div className={styles.toolbar}>
            {(!review && index.actor.editor) && <button onClick={() => command('submit')}>{actions.submit}</button>}
            {review?.status === 'pending-review' && grant.includes('review') && <><button onClick={() => command('approve')}>{actions.approve}</button><button onClick={() => command('reject')}>{actions.reject}</button></>}
            {review?.status === 'approved' && grant.includes('publish') && <button onClick={() => command('publish')}>{actions.publish}</button>}
            {entry.post.publicVersion && grant.includes('publish') && <button onClick={() => command('withdraw')}>{actions.withdraw}</button>}
          </div>
        </fieldset>}
        <ul>{[...entry.events].reverse().map((item, idx) => <li key={idx}>{item.at} · #{item.versionId} · {item.status} · 用户 {item.actor ?? '—'} {item.comments}</li>)}</ul>
      </section>}
      {index.actor.editor && <form onSubmit={(event) => {
        event.preventDefault()
        void run(async () => { const result = await mutate<BlogCategory>({ name: '', slug: '', description: '', enabled: true, allowIndexing: false, sortOrder: 0, ...category, createdAt: undefined, action: 'category' }); setCategory(result); await refresh() })
      }}>
        <fieldset disabled={busy}>
          <legend>分类管理</legend>
          <div className={styles.grid}>
            <label>分类<select value={category.id ?? ''} onChange={(event) => setCategory(index.categories.find((item) => item.id === Number(event.target.value)) ?? {})}><option value="">新增分类</option>{index.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
            {(['name', 'description', 'slug', 'seoTitle', 'seoDescription'] as const).map((field) => <div key={field}><label>{({ name: '名称', slug: 'Slug', description: '简介', seoTitle: 'SEO Title', seoDescription: 'Meta Description' })[field]}<input required value={category[field] ?? ''} onChange={(event) => setCategory({ ...category, [field]: event.target.value })} /></label>
              {(field === 'name' || field === 'description') && <FileTextStyle path={field} target={field === 'name' ? '分类名称' : '分类简介'} value={category.typography?.[field]} onChange={value => setCategory(current => {
                const typography = { ...current.typography }
                if (value) typography[field] = value
                else delete typography[field]
                return { ...current, typography }
              })} />}
            </div>)}
            <label>排序<input type="number" min="0" value={category.sortOrder ?? 0} onChange={(event) => setCategory({ ...category, sortOrder: Number(event.target.value) })} /></label>
          </div>
          <label><input type="checkbox" checked={category.enabled ?? true} onChange={(event) => setCategory({ ...category, enabled: event.target.checked })} /> 在前台显示</label>
          <label><input type="checkbox" checked={category.allowIndexing ?? false} onChange={(event) => setCategory({ ...category, allowIndexing: event.target.checked })} /> 允许收录</label>
          <button type="submit">保存分类</button>
        </fieldset>
      </form>}
      {index.actor.admin && <section><h2>审核和发布授权</h2>
        {index.users?.map((user) => <fieldset key={user.id} disabled={busy}><legend>{user.name || user.email}</legend>
          {(['review', 'publish'] as const).map((permission) => {
            const current = index.grants[user.id] ?? []
            return <label key={permission}><input type="checkbox" checked={current.includes(permission)} onChange={(event) => {
              const grant = event.target.checked ? [...current, permission] : current.filter((item) => item !== permission)
              void run(async () => { await mutate({ action: 'grant', userId: user.id, grant }); await refresh() })
            }} /> {permission === 'review' ? '审核' : '发布及下架'}</label>
          })}
        </fieldset>)}
      </section>}
    </>}
  </main>
}
