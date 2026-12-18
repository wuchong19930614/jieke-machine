import { createHash } from 'node:crypto'
import { cache } from 'react'
import type { Media } from '@/payload-types'

// Only these two published URLs were confirmed missing. Never infer a different
// customer's image from a numeric suffix, or use a new upload at the old path.
const base = 'https://yadakycgrq8fw9is.public.blob.vercel-storage.com/media/'
const repairs = new Map([
  [base + '1-1.png', { name: '1.png', bytes: 2557604, hash: '50886a358085ce9f36dc8026f2d1636d0c032a85ae9f4095bf400692f03812c9' }],
  [base + '2-2.png', { name: '2.png', bytes: 2123681, hash: '38d7a152128a6b235e2179975b467e4894f8d177896e04c442dce1a791841e29' }],
])

const verifiedURL = cache(async (url: string) => {
  const repair = repairs.get(url)
  if (!repair) return null
  const options = { signal: AbortSignal.timeout(5000), redirect: 'error' as const }
  try {
    const current = await fetch(url, { ...options, method: 'HEAD' })
    if (current.status !== 404) return null
    const replacement = base + repair.name
    const image = await fetch(replacement, options)
    if (!image.ok || Number(image.headers.get('content-length')) !== repair.bytes) return null
    const digest = createHash('sha256').update(new Uint8Array(await image.arrayBuffer())).digest('hex')
    return digest === repair.hash ? replacement : null
  } catch {
    console.warn('Banner storage verification unavailable', repair.name)
    return null
  }
})

export async function resolveBannerFile(file: Media | number | null | undefined) {
  if (!file || typeof file !== 'object' || !file.url) return file
  const repair = repairs.get(file.url)
  if (!repair || file.filesize !== repair.bytes || file.mimeType !== 'image/png'
    || file.width !== 1920 || file.height !== 800) return file
  const url = await verifiedURL(file.url)
  return url ? { ...file, url } : file
}
