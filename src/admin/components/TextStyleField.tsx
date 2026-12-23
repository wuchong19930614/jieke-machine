'use client'
// “文字样式”小面板（第 4、15 点）：平时收起只显示一行摘要，点开后设置字号（电脑 / 手机）、字体、颜色和透明度。
// 值存成 JSON；全部清空 = 跟随主题。TextStyleEditor 也被产品模块标题（ModuleTitles）直接复用
import { FieldError, useDocumentInfo, useField, useForm, useFormFields } from '@payloadcms/ui'
import type { JSONFieldClientComponent } from 'payload'
import { useEffect, useRef, useState } from 'react'

import { HEX_COLOR as HEX, TEXT_STYLE_FONTS, TEXT_STYLE_SWATCHES } from '@/lib/constants'
import { displayTextStyle, themeReference, type TextDefaults } from '@/lib/textDefaults'
import { mobileTextSize, type TextStyle } from '@/lib/textStyle'

import { readStoredStyle, typographyStorage, writeStoredStyle } from '@/lib/editorTypographyStorage'

import { useTextDefaults } from './TextDefaultsProvider'

export function TextStyleEditor({ path, target, opacity = true }: { path: string; target?: string; opacity?: boolean }) {
  const { collectionSlug, globalSlug } = useDocumentInfo()
  const storage = typographyStorage(collectionSlug || globalSlug, path)
  const storedPath = storage?.path ?? path
  const { value: stored, setValue: setStored, showError } = useField<unknown>({ path: storedPath })
  const { getField } = useForm()
  const value = readStoredStyle(stored, storage)
  const setValue = (style: TextStyle | null) => {
    setStored(writeStoredStyle(getField(storedPath)?.value, style, storage))
  }
  const reference = useTextDefaults(path)
  const panel = <StylePanel {...reference} {...{ path, target, opacity, value, setValue, showError }} />
  if (globalSlug !== 'products-page' || !/^cards\.\d+\.(title|summary)Style$/.test(path)) return panel
  return <>{panel}<label>
    <input type="checkbox" checked={!!(stored as { listHidden?:boolean })?.listHidden}
      onChange={e=>setStored({ ...getField(storedPath)?.value as object, listHidden:e.target.checked })} />
    隐藏{target}
  </label></>
}

export function FileTextStyle({ path, target, value, onChange }: { path: string; target: string; value?: TextStyle; onChange: (value: TextStyle | null) => void }) {
  return <StylePanel path={path} target={target} value={value} setValue={onChange} opacity
    defaults={themeReference({}, path)} adjustment={0} source="基础参考" />
}

function StylePanel({ path, target, opacity, value, setValue, defaults, adjustment, source, showError }: {
  path: string; target?: string; opacity: boolean; value?: TextStyle | null; setValue: (value: TextStyle | null) => void
  defaults: TextDefaults; adjustment: number; source: string; showError?: boolean
}) {
  const style: TextStyle = value && typeof value === 'object' ? value : {}
  const [open, setOpen] = useState(false)
  // 连续修改（还没重新渲染）时也在最新的值上合并，避免后一次覆盖前一次
  const latest = useRef<TextStyle>(style)
  useEffect(() => {
    latest.current = value && typeof value === 'object' ? value : {}
  }, [value])
  const set = (patch: Partial<TextStyle>) => {
    const next: Record<string, unknown> = { ...latest.current, ...patch }
    for (const key of Object.keys(next)) if (next[key] === undefined || next[key] === '' || next[key] === null) delete next[key]
    latest.current = next as TextStyle
    setValue(Object.keys(next).length ? next : null)
  }
  const num = (raw: string) => (raw.trim() === '' ? undefined : Number(raw))
  const color = style.color && HEX.test(style.color) ? style.color : ''
  const display = displayTextStyle(defaults, style, adjustment)
  const autoMobile = mobileTextSize({ size: style.size })
  const sizes = `电脑 ${display.size} / 手机 ${display.sizeMobile} px`
  const summary = [sizes, display.font, `字重 ${display.weight}`, display.color, opacity && `${display.opacity}%`].filter(Boolean).join(' · ')

  return (
    // id 与 Payload 字段的规则一致（field-路径），“定位到字段”才能找到这里
    <div id={`field-${path.replace(/\./g, '__')}`} className={`jk-ts${open ? ' jk-ts--open' : ''}${showError ? ' jk-ts--error' : ''}`}>
      <button type="button" className="jk-ts__toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="jk-ts__caret" aria-hidden>
          {open ? '▾' : '▸'}
        </span>
        {target ? `“${target}”的文字样式` : '文字样式'}
        <span className="jk-ts__summary">{source} · {summary}</span>
      </button>
      {open ? (
        <div className="jk-ts__panel">
          <label className="jk-ts__item">
            <span>电脑字号（px）</span>
            <input type="number" min={10} max={120} placeholder={String(defaults.size)} value={style.size ?? ''} onChange={(e) => set({ size: num(e.target.value) })} />
          </label>
          <label className="jk-ts__item">
            <span>手机字号（px）</span>
            <input type="number" min={10} max={120} placeholder={autoMobile ? `自动 ${autoMobile}` : String(defaults.sizeMobile)} value={style.sizeMobile ?? ''} onChange={(e) => set({ sizeMobile: num(e.target.value) })} />
          </label>
          <label className="jk-ts__item">
            <span>字体</span>
            <select value={style.font ?? ''} onChange={(e) => set({ font: e.target.value || undefined })}>
              {TEXT_STYLE_FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.value ? f.label : `${defaults.font}（默认）`}
                </option>
              ))}
            </select>
          </label>
          <label className="jk-ts__item">
            <span>字重（加粗）</span>
            <select value={style.weight ?? ''} onChange={(e) => set({ weight: e.target.value === '700' ? 700 : e.target.value === '400' ? 400 : undefined })}>
              <option value="">{defaults.weight}（默认）</option>
              <option value="400">400 常规</option>
              <option value="700">700 加粗</option>
            </select>
          </label>
          <div className="jk-ts__item jk-ts__item--wide">
            <span>颜色</span>
            <div className="jk-ts__colors">
              <button type="button" className={`jk-ts__swatch jk-ts__swatch--none${!style.color ? ' is-active' : ''}`} onClick={() => set({ color: undefined })} title={`默认颜色 ${defaults.color}`}>
                默认
              </button>
              {TEXT_STYLE_SWATCHES.map((c) => (
                <button key={c} type="button" className={`jk-ts__swatch${style.color === c ? ' is-active' : ''}`} style={{ background: c }} onClick={() => set({ color: c })} title={c} aria-label={`颜色 ${c}`} />
              ))}
              <span className="jk-picker">
                <input
                  type="color"
                  value={color || defaults.color}
                  onChange={(e) => set({ color: e.target.value.toUpperCase() })}
                  title={`用色盘选择颜色（默认 ${defaults.color}）`}
                  aria-label="用色盘选择颜色"
                />
              </span>
              <input type="text" className="jk-ts__hex" placeholder={defaults.color} value={style.color ?? ''} onChange={(e) => set({ color: e.target.value.trim() || undefined })} />
            </div>
          </div>
          {opacity ? (
            <label className="jk-ts__item jk-ts__item--wide">
              <span>透明度 {display.opacity}%{defaults.opacity !== 100 ? `（默认 ${defaults.opacity}%，拖到最右恢复默认）` : null}</span>
              <input type="range" min={10} max={100} step={1} value={display.opacity} onChange={(e) => set({ opacity: Number(e.target.value) >= 100 ? undefined : Number(e.target.value) })} />
            </label>
          ) : null}
          <div className="jk-ts__foot">
            <span>留空使用默认值。电脑按 1440px、手机按 390px 显示。
              {source !== '预览' && '未测到该位置，参数仅供参考。'}
              {style.size && !style.sizeMobile ? '手机自动取电脑字号的 85%（最低 10px）。' : null}
              {adjustment !== 0 && `自填字号另加全站调整 ${adjustment > 0 ? '+' : ''}${adjustment}px。`}</span>
            <button
              type="button"
              className="jk-ts__reset"
              onClick={() => {
                latest.current = {}
                setValue(null)
              }}
            >
              恢复默认
            </button>
          </div>
        </div>
      ) : null}
      {showError && <FieldError path={path} showError />}
    </div>
  )
}

export const TextStyleField: JSONFieldClientComponent = (props) => {
  const { path } = props
  const extra = props as unknown as { opacity?: boolean; target?: string }
  return <TextStyleEditor path={path} target={extra.target} opacity={extra.opacity !== false} />
}

// 页眉和面包屑使用独立字段，手机端面包屑沿用电脑字号，不套用文字样式的 85%。
export function FontDefaultsDescription({ path }: { path: string }) {
  const nav = path.endsWith('navFontSize')
  const { defaults, source } = useTextDefaults(nav ? 'navLabels.default' : 'breadcrumbLayout.font')
  const desktop = useFormFields(([fields]) => fields['breadcrumbLayout.fontSize']?.value as number | undefined)
  const hint = nav ? `默认 ${defaults.size}px，单个菜单项的文字样式优先。`
    : path.endsWith('.font') ? `默认字体 ${defaults.font}`
    : path.endsWith('Mobile') ? `默认 ${desktop ?? defaults.sizeMobile}px（优先沿用电脑设置）`
    : `默认 ${defaults.size}px`
  return <div className="field-description">{source} · {hint}</div>
}
