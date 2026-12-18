import { randomUUID } from 'node:crypto'
import type { PayloadHandler, Plugin } from 'payload'

// The adapter may authorize overwriting an existing basename, even for a new
// media document. Payload subsequently renames that document, breaking its URL.
// Only release receipts for isolated uploads. Leave token exchange untouched.
export function isolatedReceipt(issue: PayloadHandler): PayloadHandler {
  return async req => {
    if (req.searchParams.get('issue-client-upload') !== '1') return issue(req)
    if (!req.clone) return Response.json({ message: 'Invalid upload request' }, { status: 400 })
    const input = await req.clone().json()
    const response = await issue(req)
    if (!response.ok) return response
    const result = await response.clone().json()
    if (result.clientUploadContext?._objectKey) return response
    if (result.clientUploadContext?.allowOverwrite !== true) {
      return Response.json({ message: 'Missing isolated storage key' }, { status: 409 })
    }
    const filename = String(result.filename).replace(/(\.[^.]+)$/, '-' + randomUUID() + '$1')
    const original = req.json
    // Reuse the authenticated request and the adapter's complete validation.
    req.json = async () => ({ ...input, filename })
    try {
      const retry = await issue(req)
      if (!retry.ok || (await retry.clone().json()).clientUploadContext?._objectKey) return retry
      return Response.json({ message: 'Upload filename conflict' }, { status: 409 })
    } finally {
      req.json = original
    }
  }
}

export const protectMediaUploads: Plugin = config => {
  const route = config.endpoints && config.endpoints.find(endpoint =>
    endpoint.method === 'post' && endpoint.path === '/vercel-blob-client-upload-route')
  if (route) route.handler = isolatedReceipt(route.handler)
  return config
}
