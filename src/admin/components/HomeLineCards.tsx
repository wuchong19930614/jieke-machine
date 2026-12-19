'use client'

import { useField, useForm, useFormFields, useListDrawer } from '@payloadcms/ui'
import { useEffect, useState } from 'react'
import { fieldDomKey } from '@/lib/locate'
import { coreLines, lineCardPath, lineCards, type LineCard } from '@/lib/homeLineCards'

const imageFilter = { media: { mimeType: { like: 'image/' } } }

export function MachineColumns() {
  const modulePath = useFormFields(([fields]) => Object.keys(fields).find(key =>
    /^sections\.\d+\.module$/.test(key) && fields[key]?.value === 'standalone'))
  if (!modulePath) return null
  return <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }} key={modulePath}>
    <Columns path={modulePath.replace(/module$/, 'columns')} machine />
    <Columns path={modulePath.replace(/module$/, 'mobileColumns')} machine mobile />
  </div>
}

function Columns({ path, machine, mobile }: { path: string; machine?: boolean; mobile?: boolean }) {
  const { value, setValue } = useField<string>({ path })
  return <label>{mobile ? '手机' : '电脑'}上每行显示
    <select style={{ marginLeft: 10, padding: 6 }} value={value || (mobile ? '1' : machine ? '4' : '3')} onChange={e => setValue(e.target.value)}>
      {(mobile ? ['1', '2'] : ['1', '2', '3', '4']).map(n =>
        <option key={n} value={n}>{n} {machine ? '台设备' : '条生产线'}</option>)}
    </select>
  </label>
}

function CardEditor({ slug, name, card, change }: {
  slug: string; name: string; card: LineCard; change: (patch: Partial<LineCard>) => void
}) {
  const [Drawer, , { openDrawer, closeDrawer }] = useListDrawer({
    collectionSlugs: ['media'], selectedCollection: 'media', uploads: true,
    filterOptions: imageFilter,
  })
  const [url, setUrl] = useState('')
  useEffect(() => {
    setUrl('')
    if (!card.imageId) return
    const controller = new AbortController()
    fetch('/api/media/' + card.imageId + '?depth=0', { signal: controller.signal })
      .then(r => r.ok ? r.json() : null)
      .then(doc => { if (!controller.signal.aborted) setUrl(doc?.thumbnailURL || doc?.url || '') })
      .catch(() => { if (!controller.signal.aborted) setUrl('') })
    return () => controller.abort()
  }, [card.imageId])
  return <details style={{ borderTop: '1px solid var(--theme-elevation-150)', padding: '12px 0' }}>
    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{name}</summary>
    <div style={{ display: 'grid', gap: 10, paddingTop: 12 }}>
      {card.imageId && (url ? <img src={url} alt="" style={{ maxWidth: '100%', width: 200, maxHeight: 120, objectFit: 'contain' }} />
        : <span>媒体 #{card.imageId}（暂无预览）</span>)}
      <div>
        <button type="button" onClick={openDrawer}>{card.imageId ? '更换图片' : '选择或上传图片'}</button>
        {card.imageId && <button type="button" onClick={() => change({ imageId: undefined })}>恢复默认图片</button>}
      </div>
      <Drawer allowCreate onSelect={({ doc }) => {
        if (String(doc.mimeType).startsWith('image/')) change({ imageId: Number(doc.id) })
        closeDrawer()
      }} />
      <label className="field-type text">卡片标题
        <input id={'field-' + fieldDomKey(lineCardPath(slug, 'title'))} type="text" value={card.title ?? ''} onChange={e => change({ title: e.target.value })} />
      </label>
      <label className="field-type text">按钮文字
        <input id={'field-' + fieldDomKey(lineCardPath(slug, 'button'))} type="text" value={card.button ?? ''} onChange={e => change({ button: e.target.value })} />
      </label>
    </div>
  </details>
}

// Keep per-line overrides in the existing home JSON, keyed by product rather than display order.
export function HomeLineCards() {
  const path = 'productLines.titleStyle'
  const { getField } = useForm()
  const { value, setValue } = useField<Record<string, unknown>>({ path })
  const modulePath = useFormFields(([fields]) => Object.keys(fields).find(key =>
    /^sections\.\d+\.module$/.test(key) && fields[key]?.value === 'productLines'))
  const cards = lineCards(value)
  return <div>
    {modulePath && <Columns key={modulePath} path={modulePath.replace(/module$/, 'columns')} />}
    <p>以下设置只影响首页。图片和标题留空时沿用产品设置，按钮留空时沿用上方设置。图片替代文字取自媒体库。</p>
    {coreLines.map(([slug, item]) => <CardEditor key={slug} slug={slug} name={item.title} card={cards[slug] ?? {}}
      change={patch => {
        const previous = getField(path)?.value as Record<string, unknown> | null
        const next = lineCards(previous)
        next[slug] = { ...next[slug], ...patch }
        setValue({ ...previous, lineCards: next })
      }} />)}
  </div>
}
