'use client'

import { useAuth, useDocumentInfo, useListDrawer } from '@payloadcms/ui'
import { useEffect, useState, type ReactNode } from 'react'
import { blankLine, modules, type Catalog, type Line } from '@/lib/productionLines'
import styles from './LinesEditor.module.css'

type Option = { id: number; name: string; machine: boolean; layout: NonNullable<Line['layout']> }
type Data = { draft: Catalog; revision: number; products: Option[]; latest?: { time: string; published: boolean } }
const endpoint = '/api/production-lines/'
const card = () => ({ name: '', image: null, description: '' })

export function LineSettingsLink() {
  const { id } = useDocumentInfo()
  const { user } = useAuth()
  if (!['admin', 'developer'].includes(String(user?.role))) return null
  return id ? (
    <a target="_blank" rel="noopener" href={'/admin/production-lines?product=' + id}>
      编辑生产线分类、工艺、设备、视频和模块顺序 ↗
    </a>
  ) : (
    <p>保存产品后可设置生产线分类。</p>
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

export function LinesEditor() {
  const [data, update] = useState<Data>()
  const [id, select] = useState('')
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
        if (!r.ok) return notify(value.error)
        update(value)
        select(new URLSearchParams(location.search).get('product') || '')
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
  const { products, revision, latest } = data
  const draft = structuredClone(data.draft)
  const { categories, lines } = draft
  // Keep siblings together in the editor, preserving their order within each group.
  const parents = [null, ...new Set(categories.map((c) => c.parent).filter(Boolean))]
  categories.sort((a, b) => parents.indexOf(a.parent) - parents.indexOf(b.parent))
  const product = products.find((p) => !p.machine && String(p.id) === id)
  const line = lines[id] ?? blankLine()
  const change = () => {
    update({ ...data, draft })
    mark(true)
    retry('')
    notify('')
  }
  const edit = () => {
    lines[id] = line
    change()
  }
  async function save(publish: boolean) {
    if (!data || (publish && !confirm('发布全部分类和全部生产线扩展草稿？'))) return
    lock(true)
    const action = String(publish)
    const token = key.startsWith(action) ? key.slice(action.length) : crypto.randomUUID()
    retry(action + token)
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision, key: token, publish, catalog: draft }),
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
  function fields(row: { name: string; image: number | null; description?: string }, done = edit) {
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
    done = edit,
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
                disabled={!i || (title === '分类' && categories[i - 1]?.parent !== categories[i].parent)}
                onClick={() => move(i, i - 1)}
              >
                ↑
              </button>
              <button
                disabled={
                  i === rows.length - 1 || (title === '分类' && categories[i + 1]?.parent !== categories[i].parent)
                }
                onClick={() => move(i, i + 1)}
              >
                ↓
              </button>
              {add && (
                <button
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
    <div className={styles.editor}>
      <h1>生产线管理</h1>
      <div className={styles.bar}>
        <button disabled={busy} onClick={() => save(false)}>
          保存全部草稿
        </button>
        <button disabled={busy} onClick={() => save(true)}>
          发布全部配置
        </button>
        版本 {revision} {latest && (latest.published ? '已发布' : '草稿')} {dirty && ' · 未保存'}{' '}
        <span role="status">{message}</span>
      </div>
      <fieldset disabled={busy}>
        <details open={!id}>
          <summary>分类管理 · {categories.length} 项</summary>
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
        <label>
          生产线产品
          <select value={id} onChange={(e) => select(e.target.value)}>
            <option value="">选择产品</option>
            {products
              .filter((p) => !p.machine)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} #{p.id}
                </option>
              ))}
          </select>
        </label>
        {Object.keys(lines)
          .filter((k) => !products.some((p) => String(p.id) === k && !p.machine))
          .map((k) => (
            <button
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
        {product && (
          <div key={id}>
            <label>
              所属分类
              <select
                value={line.category ?? ''}
                onChange={(e) => {
                  line.category = e.target.value || null
                  edit()
                }}
              >
                <option value="">未关联</option>
                {categoryOptions()}
              </select>
            </label>
            {toggle(
              !!line.layout,
              (v) => {
                line.layout = v ? structuredClone(product.layout) : null
                edit()
              },
              '自定义模块顺序与显示（覆盖产品中的模块顺序，取消后恢复）',
            )}
            {line.layout &&
              list('模块顺序', line.layout, (m) =>
                toggle(
                  m.visible,
                  (v) => {
                    m.visible = v
                    edit()
                  },
                  modules.find((x) => x.key === m.key)?.title,
                ),
              )}
            {list('适用物料', line.materials, (m) => fields(m), card)}
            {list(
              '工艺步骤',
              line.steps,
              (s) => (
                <>
                  {fields(s)}
                  {list('加工方向 ' + (line.steps.indexOf(s) + 1), s.branches, (b) => fields(b), card)}
                </>
              ),
              () => ({ ...card(), branches: [] }),
            )}
            {list(
              '设备',
              line.equipment,
              (m) => (
                <>
                  {toggle(m.visible, (v) => {
                    m.visible = v
                    edit()
                  })}
                  {fields(m)}
                  {field('型号或相关信息', m.model, (v) => {
                    m.model = v
                    edit()
                  })}
                  <label>
                    关联单机
                    <select
                      value={m.machine ?? ''}
                      onChange={(e) => {
                        m.machine = Number(e.target.value) || null
                        edit()
                      }}
                    >
                      <option value="">无</option>
                      {products
                        .filter((p) => p.machine)
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              ),
              () => ({ ...card(), visible: true, machine: null, model: '' }),
            )}
            {list(
              '视频',
              line.videos,
              (v) => (
                <>
                  {toggle(v.visible, (b) => {
                    v.visible = b
                    edit()
                  })}
                  {fields(v)}
                  {field('YouTube URL', v.url, (url) => {
                    v.url = url
                    edit()
                  })}
                </>
              ),
              () => ({ name: '', visible: true, image: null, url: '' }),
            )}
            <p>视频列表为空时沿用产品原视频。原有图文、相关生产线、案例和 FAQ 仍在产品中编辑。</p>
          </div>
        )}
      </fieldset>
    </div>
  )
}
