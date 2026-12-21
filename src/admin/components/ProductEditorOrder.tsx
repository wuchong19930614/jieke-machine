'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useEffect } from 'react'

import type { UIFieldClientComponent } from 'payload'

import { ABOUT_SECTIONS, PRODUCT_SECTIONS } from '@/lib/constants'
import { PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'

export const ProductEditorOrder: UIFieldClientComponent = (props) => {
  const about = (props as { sectionKind?: string }).sectionKind === 'about'
  const sections = about ? ABOUT_SECTIONS : PRODUCT_SECTIONS
  const { id } = useDocumentInfo()
  const pending = useFormFields(([fields])=>fields.lineSettings?.value) as {id:string;line: import('@/lib/productionLines').Line} | undefined
  const category = useFormFields(([fields])=>fields.category?.value)
  const line = !about && category !== 'standalone-machine' && pending?.id === String(id) ? pending?.line : undefined
  const serialized = useFormFields(([fields]) => JSON.stringify(
    Object.keys(fields)
      .filter((path) => /^sections\.\d+\.module$/.test(path))
      .sort((a, b) => Number(a.split('.')[1]) - Number(b.split('.')[1]))
      .flatMap((path) => {
        const module = fields[path]?.value
        const visible = fields[path.replace(/\.module$/, '.visible')]?.value !== false
        return sections.some(({ value }) => value === module) ? [{ module, visible }] : []
      }),
  ))

  useEffect(() => {
    if (about || id == null) return
    const send = () => {
      const frame = document.querySelector<HTMLIFrameElement>('.live-preview-window--is-live-previewing iframe')
      frame?.contentWindow?.postMessage({ type: PRODUCT_PREVIEW_ORDER, id: String(id), rows: JSON.parse(serialized), line }, window.location.origin)
    }
    const onReady = (event: MessageEvent) => {
      const frame = document.querySelector<HTMLIFrameElement>('.live-preview-window--is-live-previewing iframe')
      if (event.origin === window.location.origin && event.source === frame?.contentWindow &&
        event.data?.type === PRODUCT_PREVIEW_ORDER && event.data?.id === String(id)) send()
    }
    window.addEventListener('message', onReady)
    send()
    return () => window.removeEventListener('message', onReady)
  }, [about, id, serialized,line])

  const rows = line?.layout?.map(r=>({module:r.key})) ?? JSON.parse(serialized) as { module: string }[]
  const order = [...new Set([...rows.map((row) => row.module), ...sections.map((section) => section.value)])]
  const prefix = about ? 'jk-about' : 'jk-product'
  const scope = `.render-fields:has(> #field-sections):has(> .${prefix}-module-${about ? 'intro' : 'hero'})`
  const ancillary = about ? '.jk-about-after-modules' : ':is(.jk-product-after-modules, #field-homeCard, #field-slug, .field-slug)'
  const rules = order.map((module, index) => `${scope} > .${prefix}-module-${module} { order: ${index + 1}; }`)
  return <style>{[
    `${scope} { display: flex; flex-direction: column; reading-flow: flex-visual; }`,
    ...(line ? [scope+' > #field-sections, '+scope+' > .jk-product-module-applications { display:none !important; }'] : []),
    ...rules,
    `${scope} > ${ancillary} { order: ${order.length + 1}; }`,
  ].join('\n')}</style>
}
