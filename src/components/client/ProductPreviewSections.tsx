'use client'

import { EquipmentCards, LineVideos, Materials, Workflow, type Machine } from '../LineCards'
import { Section } from '../Section'
import { imageIds, type Line } from '@/lib/productionLines'
import type { Media } from '@/payload-types'
import {
  createContext,
  useContext,
  type ComponentProps,
  Fragment,
  useEffect,
  useState,
  type ReactNode,
} from 'react'

import type { ProductSectionKey } from '@/lib/constants'
import { isProductSection, PRODUCT_PREVIEW_ORDER } from '@/lib/productPreviewOrder'

type Key = ProductSectionKey | 'materials' | 'equipment'
const Flow = createContext<ReactNode>(null)
export function PreviewWorkflow({ children }: { children: ReactNode }) {
  return useContext(Flow) ?? children
}
type Props = {
  hasProcessContent?: boolean
  videoBackground?: ComponentProps<typeof Section>['background']
  initialLine?: Line
  machines?: Machine[]
  texts?: ComponentProps<typeof LineVideos>['texts']
  isLine?: boolean
  id: string
  savedOrder: Key[]
  sections: Partial<Record<ProductSectionKey | 'materials' | 'equipment', ReactNode>>
}

export function ProductPreviewSections({
  id,
  savedOrder,
  sections,
  initialLine,
  hasProcessContent,
  videoBackground,
  machines = [],
  texts,
  isLine,
}: Props) {
  const [pending, setPending] = useState<{ id: string; line?: Line; order: ProductSectionKey[] }>()
  useEffect(() => {
    if (window.parent === window) return
    const onOrder = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return
      const data = event.data
      if (data?.type !== PRODUCT_PREVIEW_ORDER || data.id !== id || !Array.isArray(data.rows)) return
      const order = new Set<ProductSectionKey>()
      for (const row of data.rows) {
        if (row?.visible === true && isProductSection(row.module)) order.add(row.module)
      }
      setPending({ id, line: data.line, order: [...order] })
    }
    window.addEventListener('message', onOrder)
    window.parent.postMessage({ type: PRODUCT_PREVIEW_ORDER, id }, window.location.origin)
    return () => window.removeEventListener('message', onOrder)
  }, [id])

  const live = pending?.id === id ? pending : undefined
  const line = isLine ? (live?.line ?? initialLine) : undefined
  const [media, setMedia] = useState<Record<number, Media>>({})
  const ids = line ? [...new Set(imageIds(line).filter(Boolean))].join(',') : ''
  useEffect(() => {
    if (!ids) return
    const controller = new AbortController()
    for (const id of ids.split(',').map(Number)) {
      if (media[id]) continue
      fetch('/api/cms/media/' + id + '?depth=0', { signal: controller.signal })
        .then(async (r) => {
          if (!r.ok) throw Error(String(r.status))
          const doc = await r.json()
          setMedia((old) => ({ ...old, [id]: doc }))
        })
        .catch(() => {
          if (!controller.signal.aborted) console.warn('Preview image unavailable', id)
        })
    }
    return () => controller.abort()
  }, [ids])
  const image = (id: number | null) => (id ? media[id] : undefined)
  const order: Key[] = live?.line?.layout
    ? live.line.layout.filter((r) => r.visible).map((r) => r.key as Key)
    : [...(live?.order ?? savedOrder)]
  if (live && !live.line && line) {
    // The native editor sends only product rows. Keep existing line content in the saved layout's slots.
    for (const [key, anchor] of [['materials', 'introduction'], ['equipment', 'process']] as const) {
      if (!savedOrder.includes(key)) continue
      const index = order.indexOf(anchor)
      order.splice(index < 0 ? order.length : index + 1, 0, key)
    }
  }
  const render = (key: Key) => {
    if (isLine && key === 'process' && !hasProcessContent && !line?.steps.length) return null
    if (line) {
      if (key === 'materials')
        return line.materials.length ? (
          <Section background={{ value: 'default' }}>
            <Materials line={line} image={image} />
          </Section>
        ) : null
      if (key === 'equipment')
        return line.equipment.some((e) => e.visible) ? (
          <Section background={{ value: 'default' }}>
            <EquipmentCards line={line} machines={machines} image={image} />
          </Section>
        ) : null
      if (key === 'video' && line.videos.length && texts)
        return line.videos.some((v) => v.visible) ? (
          <Section background={videoBackground}>
            <LineVideos texts={texts} line={line} image={image} />
          </Section>
        ) : null
    }
    return sections[key]
  }
  return (
    <Flow.Provider value={line?.steps.length ? <Workflow line={line} image={image} /> : null}>
      {order.map((key) => (
        <Fragment key={key}>{render(key)}</Fragment>
      ))}
    </Flow.Provider>
  )
}
