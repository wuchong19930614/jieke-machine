'use client'

import { useAuth, useListDrawer } from '@payloadcms/ui'
import { useEffect, useState, type ReactNode } from 'react'
import type { Catalog, Line } from '@/lib/productionLines'
import styles from './LinesEditor.module.css'

type Option = { id: number; name: string; machine: boolean; layout: NonNullable<Line['layout']> }
type Data = { readOnly?: boolean; warning?: string; draft: Catalog; revision: number; products: Option[]; latest?: { time: string; published: boolean } }
const endpoint = '/api/production-lines/'
const card = () => ({ name: '', image: null, description: '' })

export function LineCategories() {
  const { user } = useAuth()
  if (!['admin', 'developer', 'editor'].includes(String(user?.role))) return null
  return (
    <details open id="production-lines" className={styles.panel}>
      <summary>生产线分类管理</summary>
      <LinesEditor />
    </details>
  )
}

function Picture({ id, set }: { id: number | null; set: (value: number | null) => void }) {
  const [Drawer, , { openDrawer, closeDrawer }] = useListDrawer({
    collectionSlugs: ['media'],
    selectedCollection: 'media',
    uploads: true,
    filterOptions: { media: { mimeType: { like: 'image/' } } },
  })
  return (
    <div>
      <button type="button" onClick={openDrawer}>
        {id ? '更换图片 #' + id : '选择或上传图片'}
      </button>
      {id && (
        <button type="button" onClick={() => set(null)}>
          移除图片
        </button>
      )}
      <Drawer
        allowCreate
        onSelect={({ doc }) => {
          if (String(doc.mimeType).startsWith('image/')) set(Number(doc.id))
          closeDrawer()
        }}
      />
    </div>
  )
}

function CategoryTree({ draft, products, readOnly }: Pick<Data, 'draft' | 'products' | 'readOnly'>) {
  const links = (category: string | null) => products
    .filter((p) => !p.machine && (draft.lines[p.id]?.category ?? null) === category)
    .map((p) => <a key={p.id} href={'/admin/collections/products/' + p.id + '/'}>{p.name}</a>)
  const branch = (parent: string | null): ReactNode => {
    const children = draft.categories.filter((c) => c.parent === parent)
    if (!children.length) return null
    return (
      <ul>
        {children.map((c) => (
          <li key={c.id}>
            <strong>{c.name || c.slug || '新分类'}</strong>{!c.enabled && '（停用）'}
            {links(c.id)}
            {branch(c.id)}
          </li>
        ))}
      </ul>
    )
  }
  const unassigned = links(null)
  return (
    <div className={styles.tree}>
      {draft.categories.length ? branch(null) : <p>暂无分类</p>}
      {!readOnly && !!unassigned.length && <div>未分类生产线{unassigned}</div>}
    </div>
  )
}

function LinesEditor() {
  const [data, update] = useState<Data>()
  const [message, notify] = useState('加载中…')
  const [busy, lock] = useState(false)
  const [dirty, mark] = useState(false)
  const [key, retry] = useState('')
  useEffect(() => {
    let active = true
    fetch(endpoint, { cache: 'no-store' })
      .then(async (r) => {
        const value = await r.json()
        if (!active) return
        if (!r.ok) return notify(r.status === 401 ? '请重新登录并完成验证' : r.status === 403 ? '当前账号没有生产线管理权限' : value.error || '无法加载生产线配置')
        update(value)
        notify('')
      })
      .catch(() => notify('无法加载生产线配置'))
    return () => {
      active = false
    }
  }, [])
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = true
    }
    if (dirty) window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  if (!data) return <p role="status">{message}</p>
  if (data.readOnly) return (
    <div className={styles.editor}>
      <p role="status">只读 · {data.warning}</p>
      <CategoryTree {...data} />
    </div>
  )
  const { products, revision } = data
  const draft = structuredClone(data.draft)
  const { categories, lines } = draft
  // Keep siblings together in the editor, preserving their order within each group.
  const parents = [null, ...new Set(categories.map((c) => c.parent).filter(Boolean))]
  categories.sort((a, b) => parents.indexOf(a.parent) - parents.indexOf(b.parent))
  const change = () => {
    update({ ...data, draft })
    mark(true)
    retry('')
    notify('')
  }
  async function save(publish: boolean) {
    if (!data || (publish && !confirm('发布分类树？不会发布其他产品草稿。'))) return
    lock(true)
    const action = String(publish)
    const token = key.startsWith(action) ? key.slice(action.length) : crypto.randomUUID()
    retry(action + token)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, key: token, publish, scope: 'categories', catalog: draft }),
      })
      const receipt = await res.json()
      if (!res.ok) return notify(receipt.error)
      update({ ...data, revision: receipt.revision, latest: receipt })
      mark(false)
      retry('')
      notify(publish ? '已发布' : '草稿已保存')
    } catch {
      notify('结果未确认，请重试相同操作')
    } finally {
      lock(false)
    }
  }
  const field = (label: string, value: string, set: (v: string) => void, multi = false) => (
    <label>
      {label}
      {multi ? (
        <textarea value={value} onChange={(e) => set(e.target.value)} />
      ) : (
        <input value={value} onChange={(e) => set(e.target.value)} />
      )}
    </label>
  )
  const toggle = (value: boolean, set: (v: boolean) => void, label = '显示') => (
    <label>
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} /> {label}
    </label>
  )
  function fields(row: { name: string; image: number | null; description?: string }, done = change) {
    return (
      <>
        {field('名称 / 标题', row.name, (v) => {
          row.name = v
          done()
        })}
        {'description' in row &&
          field(
            '介绍',
            row.description ?? '',
            (v) => {
              row.description = v
              done()
            },
            true,
          )}
        <Picture
          id={row.image}
          set={(v) => {
            row.image = v
            done()
          }}
        />
      </>
    )
  }
  function list<T>(
    title: string,
    rows: T[],
    render: (row: T) => ReactNode,
    add?: () => T,
    done = change,
    remove?: (row: T) => boolean,
  ) {
    const move = (from: number, to: number) => {
      if (from < 0 || to < 0 || from >= rows.length || to >= rows.length || from === to) return
      if (title === '分类' && categories[from].parent !== categories[to].parent) {
        notify('仅可在同级拖动，跨级请修改上级分类')
        return
      }
      rows.splice(to, 0, rows.splice(from, 1)[0])
      done()
    }
    return (
      <fieldset>
        <legend>{title}</legend>
        {rows.map((row, i) => (
          <div
            key={i}
            className={styles.row}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (!e.dataTransfer.types.includes('application/x-line-row')) return
              e.preventDefault()
              e.stopPropagation()
              const [source, index] = e.dataTransfer.getData('application/x-line-row').split('|')
              if (source === title) move(Number(index), i)
            }}
          >
            <div>
              <button
                type="button"
                draggable
                onDragStart={(e) => e.dataTransfer.setData('application/x-line-row', title + '|' + i)}
              >
                ⠿ {i + 1}
              </button>
              <button
                type="button"
                disabled={!i || (title === '分类' && categories[i - 1]?.parent !== categories[i].parent)}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                type="button"
                disabled={
                  i === rows.length - 1 || (title === '分类' && categories[i + 1]?.parent !== categories[i].parent)
                }
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              {add && (
                <button
                  type="button"
                  onClick={() => {
                    if (remove && !remove(row)) return
                    if (confirm('确认从草稿移除此项？')) {
                      rows.splice(i, 1)
                      done()
                    }
                  }}
                >
                  删除
                </button>
              )}
            </div>
            {render(row)}
          </div>
        ))}
        {add && (
          <button
            type="button"
            onClick={() => {
              rows.push(add())
              done()
            }}
          >
            ＋ 添加{title}
          </button>
        )}
      </fieldset>
    )
  }
  const categoryOptions = (exclude?: string) =>
    categories
      .filter((c) => c.id !== exclude)
      .map((c) => (
        <option key={c.id} value={c.id}>
          {c.name || c.slug}
          {c.enabled ? '' : '（停用）'}
        </option>
      ))
  return (
    <div
      className={styles.editor}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && event.target instanceof HTMLInputElement) event.preventDefault()
      }}
    >
      <CategoryTree {...data} />
      <p>分类修改发布后在前台生效。</p>
      <div className={styles.bar}>
        <button type="button" disabled={busy} onClick={() => save(false)}>
          保存设置草稿
        </button>
        <button type="button" disabled={busy} onClick={() => save(true)}>
          发布分类
        </button>
        版本 {revision} {dirty && ' · 未保存'} <span role="status">{message}</span>
      </div>
      <fieldset disabled={busy}>
        <details>
          <summary>编辑分类 · {categories.length} 项</summary>
          <p>拖动编号调整同级顺序。停用父级会隐藏整个分支。首次发布前请核对分类、图片和产品关联。</p>
          {list(
            '分类',
            categories,
            (c) => (
              <details>
                <summary>
                  {categories.find((x) => x.id === c.parent)?.name} {c.parent && ' / '}
                  {c.name || '新分类'}
                </summary>
                {toggle(
                  c.enabled,
                  (v) => {
                    c.enabled = v
                    change()
                  },
                  '启用',
                )}
                <label>
                  上级分类
                  <select
                    value={c.parent ?? ''}
                    onChange={(e) => {
                      c.parent = e.target.value || null
                      change()
                    }}
                  >
                    <option value="">顶级</option>
                    {categoryOptions(c.id)}
                  </select>
                </label>
                {fields(c, change)}
                {field('Slug', c.slug, (v) => {
                  c.slug = v
                  change()
                })}
                {field('SEO Title', c.seoTitle, (v) => {
                  c.seoTitle = v
                  change()
                })}
                {field(
                  'SEO Description',
                  c.seoDescription,
                  (v) => {
                    c.seoDescription = v
                    change()
                  },
                  true,
                )}
              </details>
            ),
            () => ({
              ...card(),
              id: crypto.randomUUID(),
              enabled: true,
              parent: null,
              slug: '',
              seoTitle: '',
              seoDescription: '',
            }),
            change,
            (c) => {
              if (
                !categories.some((x) => x.parent === c.id) &&
                !Object.values(lines).some((l) => l.category === c.id)
              )
                return true
              alert('请先移走子分类及关联产品')
              return false
            },
          )}
        </details>
        {Object.keys(lines)
          .filter((k) => !products.some((p) => String(p.id) === k && !p.machine))
          .map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                if (confirm('清除失效产品的扩展草稿？')) {
                  delete lines[k]
                  change()
                }
              }}
            >
              清除已失效关联 #{k}
            </button>
          ))}
      </fieldset>
    </div>
  )
}
