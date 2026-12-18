import { expect, it, vi } from 'vitest'
import type { PayloadRequest } from 'payload'
import type { Media } from '@/payload-types'
import { isolatedReceipt } from '@/lib/server/protectMediaUploads'
import { resolveBannerFile } from '@/lib/server/resolveBannerFile'

function request(issue = true) {
  return Object.assign(new Request('https://example.org/', {
    method: 'POST', body: JSON.stringify({ collectionSlug: 'media', filename: '1.png', mimeType: 'image/png' }),
  }), { searchParams: new URLSearchParams(issue ? 'issue-client-upload=1' : '') }) as PayloadRequest
}

it('reissues conflicting uploads with a unique filename before sending bytes', async () => {
  const req = request()
  const original = req.json
  const issue = vi.fn(async (r: PayloadRequest) => {
    const input = await r.json!()
    return Response.json({ ...input, clientUploadContext: input.filename === '1.png'
      ? { allowOverwrite: true } : { _objectKey: 'isolated' } })
  })
  const result = await (await isolatedReceipt(issue)(req)).json()
  expect(result.filename).toMatch(/^1-[a-f0-9-]{36}\.png$/)
  expect(result.clientUploadContext).toEqual({ _objectKey: 'isolated' })
  expect(req.json).toBe(original)
  expect(issue).toHaveBeenCalledTimes(2)
})

it('never returns an overwrite receipt on a second conflict', async () => {
  const issue = vi.fn(() => Response.json({ filename: '1.png', clientUploadContext: { allowOverwrite: true } }))
  expect((await isolatedReceipt(issue)(request())).status).toBe(409)
  expect(issue).toHaveBeenCalledTimes(2)
})

it('preserves permission errors, normal uploads and token exchanges', async () => {
  for (const [issue, response] of [[true, new Response(null, { status: 403 })],
    [true, Response.json({ clientUploadContext: { _objectKey: 'new' } })],
    [false, Response.json({ ok: true })]] as const) {
    const handler = vi.fn(() => response)
    expect(await isolatedReceipt(handler)(request(issue))).toBe(response)
    expect(handler).toHaveBeenCalledTimes(1)
  }
})

it('leaves unrelated uploads, mismatched sizes, healthy originals and altered candidates alone', async () => {
  const file = { url: 'https://yadakycgrq8fw9is.public.blob.vercel-storage.com/media/1-1.png',
    width: 1920, height: 800, filesize: 2557604, mimeType: 'image/png' } as Media
  const fetcher = vi.fn().mockResolvedValueOnce(new Response(null))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response('different', { headers: { 'content-length': '2557604' } }))
  vi.stubGlobal('fetch', fetcher)
  try {
    for (const other of [{ ...file, filesize: 1 }, { ...file, url: '/1-1.png' }]) {
      expect(await resolveBannerFile(other)).toBe(other)
    }
    expect(fetcher).not.toHaveBeenCalled()
    expect(await resolveBannerFile(file)).toBe(file)
    expect(await resolveBannerFile(file)).toBe(file)
    expect(fetcher).toHaveBeenCalledTimes(3)
  } finally { vi.unstubAllGlobals() }
})
