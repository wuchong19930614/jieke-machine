import { revalidatePath } from 'next/cache'
import { APIError, createLocalReq } from 'payload'
import { z } from 'zod'

import { getPayloadClient } from '@/lib/payload'
import { runEditorialCommand } from '@/lib/server/blogWorkflow'
import { blogWriter } from '@/lib/server/blogAccess'
import { checkBlogAuthority } from '@/lib/server/blogReviewPolicy'
import { checkStaff } from '@/lib/staffAuth'

const commandSchema = z.object({
  action: z.enum(['submit', 'approve', 'reject', 'publish', 'withdraw']),
  postId: z.number().int().positive(),
  versionId: z.number().int().positive(),
  key: z.string().min(8).max(120).regex(/^[a-zA-Z0-9:_-]+$/),
  comments: z.string().max(2000).optional(),
  topicConfirmed: z.boolean().optional(),
}).strict()

export async function POST(request: Request) {
  const payload = await getPayloadClient()
  const origin = request.headers.get('origin')
  if (origin && origin !== new URL(payload.config.serverURL).origin) {
    return Response.json({ code: 'FORBIDDEN_ORIGIN' }, { status: 403 })
  }
  const staff = await checkStaff(payload, request.headers, ['admin', 'editor', 'developer', 'sales'])
  if (!staff.ok) return Response.json({ code: staff.code }, { status: staff.status })
  const parsed = commandSchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return Response.json({ code: 'INVALID_COMMAND' }, { status: 400 })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined, req: { headers: request.headers } }, payload)

  try {
    const result = await runEditorialCommand(req, parsed.data)
    if (result.status === 'published' || result.status === 'withdrawn') {
      // A replay refreshes the same public paths if a previous request stopped after COMMIT.
      revalidatePath('/blog', 'layout')
      revalidatePath('/sitemap.xml')
    }
    return Response.json(result)
  } catch (error) {
    const status = error instanceof APIError ? error.status : 500
    if (status >= 500) payload.logger.error({ err: error, msg: 'Blog editorial request failed' })
    return Response.json({ code: error instanceof APIError && status < 500 ? error.message :
      status === 503 ? 'COMMIT_OUTCOME_UNKNOWN' : 'EDITORIAL_REQUEST_FAILED' }, { status })
  }
}

export async function GET(request: Request) {
  const payload = await getPayloadClient()
  const staff = await checkStaff(payload, request.headers, ['admin', 'editor'])
  if (!staff.ok) return Response.json({ code: staff.code }, { status: staff.status })
  const { user } = await payload.auth({ headers: request.headers })
  const req = await createLocalReq({ user: user ?? undefined, req: { headers: request.headers } }, payload)
  if (!await blogWriter({ req })) return Response.json({ code: 'FORBIDDEN' }, { status: 403 })
  const postId = Number(new URL(request.url).searchParams.get('postId'))
  if (!Number.isSafeInteger(postId) || postId < 1) return Response.json({ code: 'INVALID_COMMAND' }, { status: 400 })

  const { docs: [latest] } = await payload.findVersions({
    collection: 'blog-posts', where: { parent: { equals: postId } }, depth: 0, limit: 1, sort: '-id', req,
  })
  if (!latest) return Response.json({ code: 'NOT_FOUND' }, { status: 404 })
  const { docs: [event] } = await payload.find({
    collection: 'blog-version-events', where: { article: { equals: postId }, versionId: { equals: latest.id } },
    depth: 0, limit: 1, sort: '-id', req,
  })
  const status = latest.version._status === 'published' ? 'published' : event?.reviewStatus ?? 'draft'
  const article = await payload.findByID({ collection: 'blog-posts', id: postId, draft: false, depth: 0, req })
  const transitions = status === 'draft' ? ['submit'] as const : status === 'pending-review' ?
    ['approve', 'reject'] as const : status === 'approved' ? ['publish'] as const : []
  const available = await Promise.all([...transitions, ...(article._status === 'published' ? ['withdraw'] as const : [])].map(async (action) => {
    try {
      await checkBlogAuthority(req, action)
      return action
    } catch (error) {
      if (error instanceof APIError && error.status === 403) return null
      throw error
    }
  }))
  return Response.json({ versionId: latest.id, status, actions: available.filter(Boolean), comments: event?.comments }, {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}