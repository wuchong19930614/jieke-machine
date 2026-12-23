'use client'

import { useAuth, useDocumentInfo, useField, useFormFields, useForm, useListDrawer, SelectField } from '@payloadcms/ui'
import { useEffect, useEffectEvent, useState, useSyncExternalStore, type ReactNode } from 'react'
import type { FormState, SelectFieldClientComponent } from 'payload'
import { rootFor } from '@/lib/listGroups'
import { productSections, sectionOptions } from '@/lib/productSections'
import type { Catalog, Line, Category } from '@/lib/productionLines'
import styles from './LinesEditor.module.css'

type Option = { slug?: string; id: number; name: string; machine: boolean; layout: NonNullable<Line['layout']> }
type Data = {
  titleOverrides?: Record<string, string>
  publishedIds?: string[]
  publishedAssignments?: Record<string, string | null>
  readOnly?: boolean
  warning?: string
  draft: Catalog
  revision: number
  products: Option[]
  latest?: { time: string; published: boolean }
}
const endpoint = '/api/production-lines/'

export function LineCategories() {
  const { user } = useAuth()
  if (!['admin', 'developer', 'editor'].includes(String(user?.role))) return null
  return (
    <details open id="production-lines" className={styles.panel}>
      <summary>生产线大类</summary>
      <LinesEditor />
    </details>
  )
}

// List cells and filters share the list panel's one request.
let snapshot: Data | undefined
const subscribers = new Set<() => void>()
function share(value?: Data) {
  snapshot = value
  subscribers.forEach((fn) => fn())
}
export function useLineList() {
  return useSyncExternalStore(
    (fn) => {
      subscribers.add(fn)
      return () => {
        subscribers.delete(fn)
      }
    },
    () => snapshot,
    () => undefined,
  )
}
export function AssignmentCell({ rowData, cellData }: { rowData: { id: number }; cellData?: string }) {
  const data = useLineList()
  if (cellData === 'standalone-machine') return <>单机设备</>
  const name = rootFor(data?.products.find(p => p.id === rowData.id) ?? rowData, data?.draft)?.name
  return <>生产线{name ? ' · ' + name : data && !data.readOnly ? ' · 未分类' : ''}</>
}

export const ProductModuleSelect: SelectFieldClientComponent = props => {
  const category = useFormFields(([fields]) => fields.category?.value as string | undefined)
  const options = sectionOptions(category).map(({ label, value }) => ({ value, label: label.replace(/^\d+ /, '') }))
  return <SelectField {...props} field={{ ...props.field, options }} />
}

type Cards = Pick<Line, 'materials' | 'equipment'>
type Assignment = { revision: number; category: string | null; cards?: Cards; machines?: Pick<Option, 'id' | 'name'>[] }

// Keep the native array and its per-row appearance fields in sync on a type switch.
export function switchSections(fields: FormState, category: string) {
  const rows = fields.sections?.rows
  if (!rows?.length) return fields
  const state = Object.fromEntries(Object.entries(fields).filter(([path]) => !path.startsWith('sections.')))
  const source = rows.map((row, index) => ({
    module: fields[`sections.${index}.module`]?.value as string, row, index,
  }))
  const next = productSections(source, category)
  const updated = next.map((item, index) => {
    const prefix = `sections.${index}.`
    if ('row' in item) {
      const from = `sections.${item.index}.`
      for (const [path, field] of Object.entries(fields)) {
        if (path.startsWith(from)) state[prefix + path.slice(from.length)] = field
      }
      return item.row
    }
    const id = crypto.randomUUID().replaceAll('-', '').slice(0, 24)
    for (const [key, value] of Object.entries({ id, ...item, device: 'all' })) {
      state[prefix + key] = { value, valid: true }
    }
    return { id, collapsed: true }
  })
  state.sections = { ...fields.sections, rows: updated, value: updated.length }
  return state
}

export function ProductAssignment({ readOnly, path = 'category' }: { readOnly?: boolean; path?: string }) {
  const { id, lastUpdateTime } = useDocumentInfo()
  const { getFields, dispatchFields } = useForm()
  const type = useField<string>({ path })
  const assignment = useField<Assignment>({ path: 'lineAssignment' })
  const version = String(id) + ':' + String(lastUpdateTime)
  const [loaded, set] = useState<{ version: string; data?: Data; warning?: string }>()
  const data = loaded?.version === version ? loaded.data : undefined
  const warning = loaded?.version === version ? loaded.warning : ''
  const initialize = useEffectEvent((value: Assignment) => {
    assignment.setValue(type.value === 'standalone-machine' ? { ...value, category: null } : value, true)
  })
  useEffect(() => {
    let active = true
    const warn = (warning: string) => set({ version, warning })
    fetch(endpoint, { cache: 'no-store' })
      .then(async (r) => {
        const value = await r.json()
        if (!active) return
        if (!r.ok || value.readOnly) return warn(value.warning || value.error || '无权修改归属')
        set({ version, data: value })
        const line = value.draft.lines[String(id)]
        const product = value.products?.find((p: Option) => String(p.id) === String(id))
        const root = product && rootFor(product, value.draft)
        const saved = line?.category ?? (root?.enabled && value.publishedIds?.includes(root.id) ? root.id : null)
        initialize({
            revision: value.revision, category: saved,
            cards: { materials: line?.materials ?? [], equipment: line?.equipment ?? [] },
            machines: (value.products ?? []).filter((p: Option) => p.machine).map(({ id, name }: Option) => ({ id, name })),
        })
      })
      .catch(() => {
        if (active) warn('分类读取失败，请刷新重试')
      })
    return () => {
      active = false
    }
  }, [id, version])
  const groups = data?.draft.categories.filter((c) => c.enabled && !c.parent && data.publishedIds?.includes(c.id)) ?? []
  const machine = type.value === 'standalone-machine'
  const selected = machine ? 'machine' : assignment.value?.category ? 'id:' + assignment.value.category : ''
  return (
    <div className={styles.assignment}>
      <label>
        产品归属
        <select
          value={selected}
          disabled={readOnly || !data}
          onChange={(e) => {
            if (!data) return
            const standalone = e.target.value === 'machine'
            const category = standalone ? 'standalone-machine' : 'production-lines'
            if (standalone !== machine) dispatchFields({ type: 'REPLACE_STATE', state: switchSections(getFields(), category) })
            type.setValue(category)
            assignment.setValue({ ...assignment.value, revision: data.revision, category: standalone ? null : e.target.value.slice(3) })
          }}
        >
          <option value="" disabled>
            {!data && !warning ? '加载中…' : '生产线 · 请选择大类'}
          </option>
          {selected.startsWith('id:') && !groups.some((c) => 'id:' + c.id === selected) && (
            <option value={selected} disabled>
              {data?.draft.categories.find((c) => 'id:' + c.id === selected)?.name || '原分类'}（保留）
            </option>
          )}
          <optgroup label="生产线">
            {groups.map((c) => (
              <option key={c.id} value={'id:' + c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <option value="machine">单机设备</option>
        </select>
      </label>
      {warning && <small role="status">{warning}</small>}
    </div>
  )
}

const defaults = [
  ['garlic-processing-lines', 'Garlic Processing Lines'],
  ['onion-processing-lines', 'Onion Processing Lines'],
  ['fruit-vegetable-processing-lines', 'Fresh-Cut Vegetable Processing Lines'],
  ['food-drying-production-lines', 'Food Drying Production Lines'],
  ['latiao-production-lines', 'Latiao Production Lines'],
]
function makeGroup(name: string, slug: string): Category {
  return {
    name,
    slug,
    id: crypto.randomUUID(),
    description: '',
    image: null,
    enabled: true,
    parent: null,
    seoTitle: '',
    seoDescription: '',
  }
}
function CategoryTree({ draft, products, readOnly }: Pick<Data, 'draft' | 'products' | 'readOnly'>) {
  const links = (category: string | null) =>
    products
      .filter((p) => !p.machine && (draft.lines[p.id]?.category ?? rootFor(p, draft)?.id ?? null) === category)
      .map((p) => (
        <a key={p.id} href={'/admin/collections/products/' + p.id + '/'}>
          {p.name}
        </a>
      ))
  const branch = (parent: string | null): ReactNode => {
    const children = draft.categories.filter((c) => c.parent === parent)
    if (!children.length) return null
    return (
      <ul>
        {children.map((c) => (
          <li key={c.id}>
            <strong>{c.name || c.slug || '新分类'}</strong>
            {!c.enabled && '（停用）'}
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
  const [preview, setPreview] = useState(false)
  const [editing, setEditing] = useState<Category | null>(null)
  const [data, update] = useState<Data>()
  useEffect(() => {
    share(data)
    return () => share()
  }, [data])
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
        if (!r.ok)
          return notify(
            r.status === 401
              ? '请重新登录并完成验证'
              : r.status === 403
                ? '当前账号没有生产线管理权限'
                : value.error || '无法加载生产线配置',
          )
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
  if (data.readOnly)
    return (
      <div className={styles.editor}>
        <p role="status">只读 · {data.warning}</p>
        <CategoryTree {...data} />
      </div>
    )
  const { revision, products } = data
  const draft = structuredClone(data.draft)
  const { categories, lines } = draft
  // Keep siblings together in the editor, preserving their order within each group.
  const parents = [null, ...new Set(categories.map((c) => c.parent).filter(Boolean))]
  categories.sort((a, b) => parents.indexOf(a.parent) - parents.indexOf(b.parent))
  const change = (next: Category[]) => {
    update({ ...data, draft: { ...draft, categories: next } })
    mark(true)
    retry('')
    notify('')
  }
  async function save(publish: boolean) {
    if (!data || (publish && !confirm('发布分类？不会发布其他产品草稿。'))) return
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
      update({ ...data, revision: receipt.revision, latest: receipt, draft })
      mark(false)
      retry('')
      notify(publish ? '已发布' : '草稿已保存')
    } catch {
      notify('结果未确认，请重试相同操作')
    } finally {
      lock(false)
    }
  }
  const groups = categories.filter((c) => !c.parent)
  const missing = defaults.filter(
    ([slug, name]) => !categories.some((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase()),
  )
  const addDefaults = () => {
    const ordered = defaults.map(([slug, name]) => {
      const match = groups.find((c) => c.slug === slug || c.name.toLowerCase() === name.toLowerCase())
      if (match?.name === 'Fruit & Vegetable Processing Lines' && match.slug === slug) return { ...match, name }
      return match ?? makeGroup(name, slug)
    })
    change([...ordered, ...categories.filter(c => !ordered.some(item => item.id === c.id))])
  }
  const apply = () => {
    if (!editing) return
    const name = editing.name.trim()
    if (!name || !/[A-Za-z]/.test(name) || /[\u4e00-\u9fff]/.test(name)) return notify('请填写英文名称')
    if (categories.some((c) => c.id !== editing.id && c.name.toLowerCase() === name.toLowerCase()))
      return notify('分类名称重复')
    const slug =
      editing.slug ||
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
    if (categories.some((c) => c.id !== editing.id && c.slug === slug)) return notify('分类网址重复，请换一个名称')
    const item = { ...editing, name, slug }
    const index = categories.findIndex((c) => c.id === item.id)
    setEditing(null)
    change(index < 0 ? [...categories, item] : categories.map(c => c.id === item.id ? item : c))
  }
  function display(c: Category, index: number, siblings: Category[]): ReactNode {
    const children = categories.filter((x) => x.parent === c.id)
    const count = products.filter(p => !p.machine && (c.parent ? lines[p.id]?.category : rootFor(p, draft)?.id) === c.id).length
    const linked = Object.values(lines).filter((l) => l.category === c.id).length
    const move = (offset: number) => {
      const from = categories.indexOf(c),
        to = categories.indexOf(siblings[index + offset])
      if (to < 0) return
      change(categories.map((item, i) => i === from ? categories[to] : i === to ? c : item))
    }
    return (
      <div className={styles.tile} key={c.id}>
        <strong>
          {c.name}
          {!c.enabled && '（停用）'}
        </strong>
        <div className={styles.controls}>
          <small>{count} 款</small>
          <button type="button" disabled={!index} aria-label={'上移 ' + c.name} onClick={() => move(-1)}>
            ↑
          </button>
          <button
            type="button"
            disabled={index === siblings.length - 1}
            aria-label={'下移 ' + c.name}
            onClick={() => move(1)}
          >
            ↓
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(c)
              notify('')
            }}
          >
            编辑
          </button>
          <button
            type="button"
            onClick={() => {
              if (count || linked || children.length || Object.values(data?.publishedAssignments ?? {}).includes(c.id))
                return notify('请先调整并发布关联产品，或移除下级分类')
              if (confirm('确认删除 ' + c.name + '？发布后导航同步更新。')) {
                change(categories.filter(item => item.id !== c.id))
              }
            }}
          >
            删除
          </button>
        </div>
        {!!children.length && (
          <details>
            <summary>原有小类 · {children.length}</summary>
            {children.map(display)}
          </details>
        )}
      </div>
    )
  }
  return (
    <div className={styles.editor}>
      <p>只需填写英文名称，发布后同步至 Products 左侧导航。单机设备不设下级分类。</p>
      <button type="button" onClick={() => setPreview(!preview)} aria-expanded={preview}>
        查看前台导航 ↗
      </button>
      {preview && (
        <div className={styles.preview}>
          <div>
            <strong>Production Lines</strong>
            {groups
              .filter((c) => c.enabled)
              .map((c) => (
                <div key={c.id}>{data.titleOverrides?.[c.id] || c.name}</div>
              ))}
          </div>
          <div>
            <strong>Standalone Machines</strong>
            {data.products
              .filter((p) => p.machine)
              .map((p) => (
                <div key={p.id}>{p.name}</div>
              ))}
          </div>
        </div>
      )}
      <div className={styles.bar}>
        <button type="button" disabled={busy || !!editing} onClick={() => setEditing(makeGroup('', ''))}>
          ＋ 新增大类
        </button>
        <button type="button" disabled={busy || !!editing} onClick={() => save(true)}>
          发布分类
        </button>
        <button type="button" disabled={busy || !!editing} onClick={() => save(false)}>
          保存设置草稿
        </button>
        {missing.length > 0 && (
          <button type="button" disabled={busy || !!editing} onClick={addDefaults}>
            补齐五大类（草稿）
          </button>
        )}
        {dirty && '未保存'} <span role="status">{message}</span>
      </div>
      {editing && (
        <div
          className={styles.row}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
              e.preventDefault()
              apply()
            }
          }}
        >
          <label>
            英文名称（导航及页面大标题）
            <input
              autoFocus
              maxLength={160}
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <label>
            页面说明（选填）
            <textarea
              rows={4}
              maxLength={3000}
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={editing.enabled}
              onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
            />
            启用
          </label>
          <button type="button" onClick={apply}>
            应用到草稿
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null)
              notify('')
            }}
          >
            取消
          </button>
        </div>
      )}
      <fieldset disabled={busy || !!editing} className={styles.tiles}>
        {groups.map(display)}
      </fieldset>
      <details>
        <summary>查看产品归属</summary>
        <CategoryTree {...data} />
      </details>
    </div>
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

export function ProductCards({ kind, readOnly }: { kind: keyof Cards; readOnly?: boolean }) {
  const { dispatchFields, setModified } = useForm()
  const assignment = useFormFields(([fields]) => fields.lineAssignment?.value as Assignment | undefined)
  const cards = assignment?.cards
  if (!cards) return <p>请先确认产品归属已加载并且有编辑权限。</p>
  const items = cards[kind]
  const label = kind === 'equipment' ? '设备' : '物料'
  function edit(change: (rows: (Cards['materials'][number] | Cards['equipment'][number])[]) => void) {
    const rows = [...items]
    change(rows)
    dispatchFields({ type: 'UPDATE', path: 'lineAssignment', value: {
      ...assignment, cards: { ...cards, [kind]: rows },
    } })
    setModified(true)
  }
  return <fieldset className={styles.editor} disabled={readOnly}>
    {items.map((item, index) => {
      const patch = (values: Partial<Cards['equipment'][number]>) =>
        edit(rows => { rows[index] = { ...item, ...values } })
      return <fieldset key={index}>
        <legend>{label} {index + 1}</legend>
        <Picture id={item.image} set={image => patch({ image })} />
        <label>英文名称 *<input value={item.name} onChange={e => patch({ name: e.target.value })} /></label>
        <label>说明<textarea value={item.description} onChange={e => patch({ description: e.target.value })} /></label>
        {'machine' in item && <>
          <label>型号或相关信息<input value={item.model} onChange={e => patch({ model: e.target.value })} /></label>
          <label>关联单机<select value={item.machine ?? ''} onChange={e => patch({ machine: Number(e.target.value) || null })}>
            <option value="">无</option>
            {assignment.machines?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
          <label><input type="checkbox" checked={item.visible} onChange={e => patch({ visible: e.target.checked })} /> 显示</label>
        </>}
        <button type="button" disabled={!index} onClick={() => edit(rows => rows.splice(index - 1, 0, ...rows.splice(index, 1)))}>上移</button>
        <button type="button" disabled={index === items.length - 1} onClick={() => edit(rows => rows.splice(index + 1, 0, ...rows.splice(index, 1)))}>下移</button>
        <button type="button" onClick={() => edit(rows => rows.splice(index, 1))}>移除</button>
      </fieldset>
    })}
    <button type="button" onClick={() => edit(rows => rows.push({
      name: '', description: '', image: null,
      ...(kind === 'equipment' ? { visible: true, machine: null, model: '' } : {}),
    }))}>添加{label}</button>
  </fieldset>
}
