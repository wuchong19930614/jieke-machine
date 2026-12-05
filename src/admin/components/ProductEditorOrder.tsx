'use client'

import { useDocumentInfo, useFormFields } from '@payloadcms/ui'
import { useEffect } from 'react'

import { PRODUCT_SECTIONS } from '@/lib/constants'
import { isProductSection, PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'

export function ProductEditorOrder() {
  const { id } = useDocumentInfo()
  const serialized = useFormFields(([fields]) => JSON.stringify(
    Object.keys(fields)
      .filter((path) => /^sections\.\d+\.module$/.test(path))
      .sort((a, b) => Number(a.split('.')[1]) - Number(b.split('.')[1]))
      .flatMap((path) => {
        const module = fields[path]?.value
        const visible = fields[path.replace(/\.module$/, '.visible')]?.value !== false
        return isProductSection(module) ? [{ module, visible }] : []
      }),
  ))

  useEffect(() => {
    if (id == null) return
    const send = () => {
      const frame = document.querySelector<HTMLIFrameElement>('.live-preview-window--is-live-previewing iframe')
      frame?.contentWindow?.postMessage({ type: PRODUCT_PREVIEW_ORDER, id: String(id), rows: JSON.parse(serialized) }, window.location.origin)
    }
    const onReady = (event: MessageEvent) => {
      const frame = document.querySelector<HTMLIFrameElement>('.live-preview-window--is-live-previewing iframe')
      if (event.origin === window.location.origin && event.source === frame?.contentWindow &&
        event.data?.type === PRODUCT_PREVIEW_ORDER && event.data?.id === String(id)) send()
    }
    window.addEventListener('message', onReady)
    send()
    return () => window.removeEventListener('message', onReady)
  }, [id, serialized])

  const rows = JSON.parse(serialized) as { module: string }[]
  const order = [...new Set([...rows.map((row) => row.module), ...PRODUCT_SECTIONS.map((section) => section.value)])]
  const scope = '.render-fields:has(> #field-sections):has(> .jk-product-module-hero)'
  const rules = order.map((module, index) => `${scope} > .jk-product-module-${module} { order: ${index + 1}; }`)
  return <style>{[
    `${scope} { display: flex; flex-direction: column; reading-flow: flex-visual; }`,
    ...rules,
    `${scope} > .jk-product-after-modules { order: ${order.length + 1}; }`,
  ].join('\n')}</style>
}
