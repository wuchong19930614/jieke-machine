import { APIError, type CollectionConfig } from 'payload'

import { denyAll, getStaff, isAdmin } from '@/access'
import { blogWriter } from '@/lib/server/blogAccess'

const plannedProducts = [
  'Latiao / Spicy Snack Production Line',
  'Fruit and Vegetable Processing Line',
  'Garlic Processing Line',
  'Food Drying Production Line',
  'Tornado Cutting Machine',
  '3D Vegetable Dicing Machine',
  'Multi-Station Automatic Fruit Peeling Machine',
] as const

export const ProductPageCMSMapping: CollectionConfig = {
  slug: 'product-page-cms-mapping',
  admin: { group: 'Blog', useAsTitle: 'planningProduct' },
  access: { read: blogWriter, create: isAdmin, update: isAdmin, delete: denyAll },
  hooks: {
    beforeValidate: [
      async ({ data, operation, originalDoc, req }) => {
        if (!data) return data
        const planningProduct = data.planningProduct ?? originalDoc?.planningProduct
        if (typeof planningProduct !== 'string' || !/^P00[1-7]$/.test(planningProduct) || (operation === 'update' && originalDoc && planningProduct !== originalDoc.planningProduct)) {
          throw new APIError('Use a fixed planning Product ID from P001 to P007.', 400)
        }

        const number = Number(planningProduct.slice(-1))
        const fixed = { planningProduct, pageId: 'PROD00' + number, productName: plannedProducts[number - 1] }
        const status = data.status ?? originalDoc?.status
        if (status !== 'verified') return { ...data, ...fixed, currentSlug: null, publicUrl: null, verifiedAt: null, verifiedBy: null }

        const actor = getStaff(req)
        const relationship = data.product === undefined ? originalDoc?.product : data.product
        const productID = typeof relationship === 'object' ? relationship?.id : relationship
        if (!actor || !productID) throw new APIError('A human verifier and a CMS product record are required.', 400)
        const { docs: [product] } = await req.payload.find({
          collection: 'products', draft: false, depth: 0, limit: 1, req,
          where: { id: { equals: productID }, _status: { equals: 'published' } },
        })
        if (!product?.slug) throw new APIError('Select a currently published product.', 400)
        return {
          ...data, ...fixed, currentSlug: product.slug, publicUrl: '/products/' + product.slug + '/',
          verifiedAt: new Date().toISOString(), verifiedBy: actor.id,
        }
      },
    ],
  },
  fields: [
    {
      name: 'planningProduct', type: 'select', required: true, unique: true,
      options: plannedProducts.map((name, index) => ({ label: 'P00' + (index + 1) + ' ' + name, value: 'P00' + (index + 1) })),
    },
    { name: 'pageId', type: 'text', required: true, unique: true, admin: { readOnly: true } },
    { name: 'productName', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'product', type: 'relationship', relationTo: 'products', unique: true },
    { name: 'currentSlug', type: 'text', admin: { readOnly: true } },
    { name: 'publicUrl', type: 'text', admin: { readOnly: true } },
    { name: 'status', type: 'select', options: ['pending', 'verified'], required: true, defaultValue: 'pending' },
    { name: 'verifiedAt', type: 'date', admin: { readOnly: true } },
    { name: 'verifiedBy', type: 'relationship', relationTo: 'users', admin: { readOnly: true } },
  ],
}

export const BlogVersionEvents: CollectionConfig = {
  slug: 'blog-version-events',
  admin: { group: 'Blog', useAsTitle: 'articleCode', defaultColumns: ['articleCode', 'versionId', 'reviewStatus', 'actor', 'createdAt'] },
  access: { read: blogWriter, create: denyAll, update: denyAll, delete: denyAll },
  fields: [
    { name: 'articleCode', type: 'text', required: true, index: true },
    { name: 'article', type: 'relationship', relationTo: 'blog-posts', required: true, index: true },
    { name: 'versionId', type: 'number', required: true, index: true },
    { name: 'reviewStatus', type: 'select', options: ['draft', 'pending-review', 'approved', 'rejected', 'published', 'withdrawn'], required: true },
    { name: 'actor', type: 'relationship', relationTo: 'users', required: true },
    { name: 'contentHash', type: 'text', required: true },
    { name: 'snapshot', type: 'textarea', required: true },
    { name: 'comments', type: 'textarea' },
    { name: 'topicConfirmed', type: 'checkbox' },
    { name: 'publicUrl', type: 'text' },
    { name: 'publishedVersionId', type: 'number' },
  ],
}

export const BlogSlugClaims: CollectionConfig = {
  slug: 'blog-slug-claims',
  admin: { hidden: true },
  access: { read: denyAll, create: denyAll, update: denyAll, delete: denyAll },
  fields: [
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'articleId', type: 'text', required: true, index: true },
    { name: 'status', type: 'select', options: ['draft', 'current', 'historical'], required: true },
  ],
}
