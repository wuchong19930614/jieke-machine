'use client'
import { useConfig, useFormFields } from '@payloadcms/ui'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

import { fontAdjustment, themeReference, type TextDefaults } from '@/lib/textDefaults'
import type { Theme } from '@/payload-types'

import { previewDefaults } from './previewDefaults'

const PreviewFrame = createContext<(frame: HTMLIFrameElement | null) => void>(() => {})
export const useSetTextPreview = () => useContext(PreviewFrame)

type Defaults = { doc: string | null; theme?: Partial<Theme>; preview?: Map<string, TextDefaults> }
const Context = createContext<Defaults>({ doc: null })

export function TextDefaultsProvider({ children, doc }: { children: ReactNode; doc: string | null }) {
  const { config } = useConfig()
  const api = config.routes.api
  const [data, setData] = useState<Defaults>({ doc: null })
  const [frame, setFrame] = useState<HTMLIFrameElement | null>(null)
  useEffect(() => {
    if (!doc || doc === 'global:theme' || !/^(global:|products:|cases:|pages:)/.test(doc)) return
    const controller = new AbortController()
    setData({ doc })
    void fetch(`${api}/globals/theme/?depth=0&draft=true`, { signal: controller.signal, cache: 'no-store' })
      .then((res) => res.ok ? res.json() : null)
      .then((theme) => {
        if (theme && !controller.signal.aborted) setData((prev) => ({ ...prev, theme }))
      })
      .catch(() => { /* 离线或无权限时只显示基础参考值 */ })
    return () => controller.abort()
  }, [api, doc])

  useEffect(() => {
    if (!frame || !doc || doc === 'global:theme') return
    let timer: number | undefined
    const measure = () => {
      let preview: Defaults['preview']
      try {
        const source = frame.contentDocument
        if (source?.body) preview = previewDefaults(source, doc)
      } catch {
        // 预览中跨域样式不可读时，退回标注来源的参考值。
        preview = undefined
      }
      setData((prev) => ({ ...prev, preview }))
    }
    // 保存后的局部刷新不会触发 iframe load。只跟踪排版相关变化，忽略轮播计时和定位闪烁。
    const observer = new MutationObserver((changes) => {
      if (!changes.some(({ target, type, addedNodes, removedNodes }) => {
        const node = target as Element
        if (type === 'childList') {
          return node.matches('style[data-theme-text]') || [...addedNodes, ...removedNodes].some((child) =>
            child.nodeType === Node.ELEMENT_NODE && ((child as Element).matches('[data-locate],style[data-theme-text]') || (child as Element).querySelector('[data-locate]')))
        }
        return node.matches('html, section, main, header, footer, [data-locate]')
      })) return
      window.clearTimeout(timer)
      timer = window.setTimeout(measure, 120)
    })
    const connect = () => {
      observer.disconnect()
      const source = frame.contentDocument
      if (source?.documentElement) observer.observe(source.documentElement, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['data-locate', 'class', 'style'],
      })
      measure()
    }
    connect()
    frame.addEventListener('load', connect)
    return () => {
      observer.disconnect()
      frame.removeEventListener('load', connect)
      window.clearTimeout(timer)
      setData((prev) => ({ ...prev, preview: undefined }))
    }
  }, [frame, doc])
  return <PreviewFrame.Provider value={setFrame}>
    <Context.Provider value={data.doc === doc ? data : { doc }}>{children}</Context.Provider>
  </PreviewFrame.Provider>
}

export function useTextDefaults(path: string) {
  const { doc, preview, theme } = useContext(Context)
  const editingTheme = doc === 'global:theme'
  const current = useFormFields(([fields]) => editingTheme ? JSON.stringify({
    headingFont: fields.headingFont?.value, bodyFont: fields.bodyFont?.value,
    fontWeight: fields.fontWeight?.value, palette: fields.palette?.value,
    baseFontSize: fields.baseFontSize?.value, fontScale: fields.fontScale?.value,
    quoteButtonColor: fields.quoteButtonColor?.value,
  }) : null)
  const settings: Partial<Theme> = current ? JSON.parse(current) : theme ?? {}
  const key = path.replace(/Style$/, '')
  const measured = preview?.get(key)
  return {
    defaults: measured ?? themeReference(settings, key, doc === 'global:home-page'),
    adjustment: fontAdjustment(settings),
    source: measured ? '预览' : current || theme ? '主题参考' : '基础参考',
  }
}
