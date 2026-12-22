'use client'
// 产品和案例详情各模块顶部的文案和文字样式。
// 数据仍存在 sectionTexts（模块文案覆盖）里，这里只是把输入框放到对应模块旁边；输入框 id 与原字段一致，前台点选定位照常可用
import { TextInput, useConfig, useField, useForm } from '@payloadcms/ui'
import type { UIFieldClientComponent } from 'payload'
import { useEffect, useState } from 'react'

import { caseGallery, type CaseGallery } from '@/lib/caseGallery'
import { isButtonTextKey } from '@/lib/textStyle'

import { TextStyleEditor } from './TextStyleField'

type Item = { key: string; label: string; placeholder: string; styled?: boolean }
type TemplateTexts = Record<string, unknown>
type TemplateGroup = 'product' | 'caseDetail'

// 同一后台页面的多个模块共用一个查询。失败不缓存；短期缓存避免跳回别的记录时显示过时模板。
const REUSE_MS = 10_000
const templateCache = new Map<string, { at: number; request: Promise<Partial<Record<TemplateGroup, TemplateTexts>> | null> }>()
function loadTemplates(api: string) {
  const cached = templateCache.get(api)
  if (cached && Date.now() - cached.at < REUSE_MS) return cached.request
  const request = fetch(`${api}/globals/ui-texts?depth=0`, { credentials: 'include' })
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`读取界面文案失败：${res.status}`))))
    .then((doc: Partial<Record<TemplateGroup, TemplateTexts>> | null) => doc)
  const entry = { at: Date.now(), request: request.catch(() => null) }
  templateCache.set(api, entry)
  request.catch(() => {
    if (templateCache.get(api) === entry) templateCache.delete(api)
  })
  return entry.request
}

// 灰色占位字显示前台实际会用的全站文字：界面文案里改过就用改后的，勾了隐藏就提示隐藏，都没有时用代码里的初始文字
function sitewideText(item: Item, texts: TemplateTexts | null): string {
  if (texts?.[`${item.key}Hidden`] === true) return '（全站已隐藏）'
  const value = texts?.[item.key]
  if (typeof value === 'string' && value.trim()) return value
  return item.placeholder || '（默认不显示）'
}

function TitleInput({ item, texts }: { item: Item; texts: TemplateTexts | null }) {
  const path = `sectionTexts.${item.key}`
  const { value, setValue } = useField<string>({ path })
  return (
    <div>
      <TextInput
        path={path}
        value={value ?? ''}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setValue(e.target.value)}
        label={item.label}
        placeholder={sitewideText(item, texts)}
      />
      {item.styled ? <TextStyleEditor path={`${path}Style`} target={item.label} opacity={!isButtonTextKey(item.key)} /> : null}
    </div>
  )
}

function CaseGallerySettings() {
  const path = 'sectionTexts.photosStyle'
  const { value, setValue } = useField<Record<string, unknown>>({ path })
  const { getField } = useForm()
  const settings = caseGallery(value)
  function update(change: CaseGallery) {
    const current = getField(path)?.value as Record<string, unknown> | undefined
    setValue({ ...current, gallery: { ...caseGallery(current), ...change } })
  }
  return (
    <div style={{ marginTop: 16 }}>
      <label>电脑每行显示
        <select style={{ marginLeft: 10, padding: 6 }} value={settings.columns ?? ''}
          onChange={e => update({ columns: Number(e.target.value) || undefined })}>
          <option value="">自动（最多 3 张）</option>
          {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n} 张</option>)}
        </select>
      </label>
      <label style={{ display: 'block', marginTop: 16 }}>现场说明（选填）
        <textarea id="field-photoDescription" rows={6} style={{ display: 'block', width: '100%', resize: 'vertical', marginTop: 6, padding: 10 }}
          placeholder="显示在整组照片上方，可分段填写现场情况、安装过程和运行效果。"
          value={settings.description} onChange={e => update({ description: e.target.value })} />
      </label>
      <TextStyleEditor path="photoDescriptionStyle" target="现场说明" />
    </div>
  )
}

export const ModuleTitles: UIFieldClientComponent = (props) => {
  const { items: configured, inlineLabel, group = 'product' } = props as unknown as { items?: Item[]; inlineLabel?: string; group?: TemplateGroup }
  const items = (configured ?? []).filter((item) => item.key)
  const { config } = useConfig()
  const [texts, setTexts] = useState<TemplateTexts | null>(null)
  useEffect(() => {
    let cancelled = false
    void loadTemplates(`${config.serverURL ?? ''}${config.routes.api}`).then((result) => {
      if (!cancelled) setTexts(result?.[group] ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [config.serverURL, config.routes.api, group])
  if (!items.length) return null
  if (inlineLabel && items.length === 1) {
    return <div className="jk-case-overview-heading"><TitleInput item={{ ...items[0], label: inlineLabel }} texts={texts} /></div>
  }
  return (
    <div className="jk-module-titles">
      <p className="jk-module-titles__head">本模块标题和按钮文字</p>
      <div className="jk-module-titles__grid">
        {items.map((item) => (
          <TitleInput key={item.key} item={item} texts={texts} />
        ))}
      </div>
      {group === 'caseDetail' && items[0].key === 'photos' && <CaseGallerySettings />}
      <p className="jk-module-titles__hint">灰色字是现在全站统一显示的文字（在“界面文案 › {group === 'product' ? '产品详情模板' : '案例详情'}”里改）；在这里填写只改本条记录，清空就恢复全站文字。</p>
    </div>
  )
}
