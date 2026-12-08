import { APIError, type PayloadRequest } from 'payload'

import { getStaff } from '@/access'
import type { BlogPost } from '@/payload-types'

export type BlogAction = 'submit' | 'approve' | 'reject' | 'publish'

export async function checkBlogAuthority(req: PayloadRequest, action: BlogAction) {
  const staff = getStaff(req)
  if (!staff) throw new APIError('Sign in to the CMS.', 401)
  const actor = await req.payload.findByID({ collection: 'users', id: staff.id, depth: 0, req })
  if (action === 'submit') {
    if (actor.role === 'admin' || (actor.role === 'editor' && !actor.editScope?.limited)) return actor
  } else {
    const permission = action === 'publish' ? 'publish' : 'review'
    if (actor.blogPermissions?.includes(permission)) return actor
  }
  throw new APIError('Your account is not authorized for this editorial operation.', 403)
}

function recordId(value: number | { id: number } | null | undefined) {
  return typeof value === 'object' ? value?.id : value
}

function uploadIds(node: unknown): number[] {
  if (!node || typeof node !== 'object') return []
  const { type, relationTo, value, children } = node as { type?: string; relationTo?: string; value?: number | { id: number }; children?: unknown[] }
  const own = type === 'upload' && relationTo === 'media' ? [recordId(value) ?? 0] : []
  return [...own, ...(Array.isArray(children) ? children.flatMap(uploadIds) : [])]
}

export async function checkBlogReleasePrerequisites(req: PayloadRequest, post: BlogPost) {
  const { payload } = req
  const category = recordId(post.category)
  const product = recordId(post.primaryProduct)
  const cover = recordId(post.coverImage)
  if (!category || !product || !cover || !post.coverAlt?.trim() || !post.author?.trim() ||
      !post.excerpt?.trim() || !post.seoTitle?.trim() || !post.seoDescription?.trim() || !post.content?.root.children.length) {
    throw new APIError('Complete the content, author, excerpt, SEO fields, category, product and cover ALT.', 409)
  }
  const relatedProducts = (post.relatedProducts ?? []).map(recordId)
  const media = [...new Set([cover, ...uploadIds(post.content.root)])]
  const [categories, mappings, products, assets] = await Promise.all([
    payload.count({ collection: 'blog-categories', req, where: { id: { equals: category }, enabled: { equals: true } } }),
    payload.count({
      collection: 'product-page-cms-mapping', req,
      where: { planningProduct: { equals: post.productId }, status: { equals: 'verified' }, product: { equals: product } },
    }),
    payload.count({
      collection: 'products', req,
      where: { id: { in: [...new Set([product, ...relatedProducts])] }, _status: { equals: 'published' } },
    }),
    payload.count({ collection: 'media', req, where: { id: { in: media } } }),
  ])
  if (!categories.totalDocs || !mappings.totalDocs || products.totalDocs !== new Set([product, ...relatedProducts]).size) {
    throw new APIError('Verify the category and each product relationship before publication.', 409)
  }
  if (assets.totalDocs !== media.length) throw new APIError('One or more article images no longer exist.', 409)
  const inline = media.filter((id) => id !== cover || uploadIds(post.content?.root).includes(id))
  if (inline.length) {
    const { docs } = await payload.find({ collection: 'media', req, depth: 0, pagination: false, where: { id: { in: inline } } })
    if (docs.some((item) => !item.alt?.trim())) throw new APIError('Provide an ALT description for each inline image.', 409)
  }
}
