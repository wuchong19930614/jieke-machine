import { cache } from 'react'
import { current, lineFiles } from './lineStore'
import { getPayloadClient } from '../payload'
import { activeCategories } from '../productionLines'
import type { Media } from '@/payload-types'

export const publicLines = cache(async () => {
  try {
    const files = lineFiles()
    const catalog = files && (await current(files)).state.published
    return catalog && { ...catalog, categories: activeCategories(catalog.categories) }
  } catch (e) {
    console.error('Cannot read published production lines', e instanceof Error ? e.name : 'unknown')
    throw e
  }
})
export async function lineImages(ids: (number | null)[]) {
  const images = new Map<number, Media>()
  const unique = [...new Set(ids.filter(Boolean))]
  if (unique.length) {
    const payload = await getPayloadClient()
    const { docs } = await payload.find({
      collection: 'media',
      depth: 0,
      pagination: false,
      where: { id: { in: unique } },
    })
    for (const doc of docs) images.set(doc.id, doc)
  }
  return (id: number | null) => (id ? images.get(id) : undefined)
}
export async function optionalLines() {
  return publicLines().catch(() => null)
}
