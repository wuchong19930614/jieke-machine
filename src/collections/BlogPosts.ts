import { APIError, type CollectionConfig } from 'payload'

import { denyAll } from '@/access'
import { getBlogPlan, normalizeBlogSlug } from '@/lib/blogEditorial'
import { blogWriter, guardBlogStorage } from '@/lib/server/blogAccess'

export const BlogPosts: CollectionConfig = {
  slug: 'blog-posts',
  admin: { group: 'Blog', useAsTitle: 'title', defaultColumns: ['title', 'articleId', 'slug', 'updatedAt'] },
  access: { create: blogWriter, update: blogWriter, read: blogWriter, readVersions: blogWriter, delete: denyAll },
  versions: { maxPerDoc: 0, drafts: { validate: true } },
  hooks: {
    beforeOperation: [guardBlogStorage],
    beforeValidate: [
      ({ data, operation, originalDoc }) => {
        if (!data) return data
        const articleId = data.articleId ?? originalDoc?.articleId
        const plan = typeof articleId === 'string' ? getBlogPlan(articleId) : null
        if (!plan || (operation === 'update' && originalDoc && originalDoc.articleId !== articleId)) {
          throw new APIError('Article ID must match the approved plan and cannot be changed.', 400)
        }
        const slug = normalizeBlogSlug(data.slug ?? originalDoc?.slug ?? '')
        if (!slug) throw new APIError('Enter a nonempty article slug outside reserved routes.', 400)
        return { ...data, slug, articleId, productId: plan.productId, targetPageId: plan.targetPageId }
      },
    ],
  },
  fields: [
    { name: 'articleId', type: 'text', required: true, unique: true },
    { name: 'title', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true },
    { name: 'productId', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'targetPageId', type: 'text', required: true, admin: { readOnly: true } },
    { name: 'primaryProduct', type: 'relationship', relationTo: 'products' },
    { name: 'category', type: 'relationship', relationTo: 'blog-categories' },
    { name: 'excerpt', type: 'textarea' },
    { name: 'coverImage', type: 'upload', relationTo: 'media' },
    { name: 'coverAlt', type: 'text' },
    { name: 'content', type: 'richText' },
    { name: 'seoTitle', type: 'text' },
    { name: 'seoDescription', type: 'textarea' },
    { name: 'focusKeyword', type: 'text' },
    { name: 'supportingKeywords', type: 'json' },
    { name: 'relatedProducts', type: 'relationship', relationTo: 'products', hasMany: true },
    { name: 'relatedArticles', type: 'relationship', relationTo: 'blog-posts', hasMany: true },
    { name: 'author', type: 'text' },
    { name: 'noindex', type: 'checkbox', defaultValue: false },
    { name: 'publishedAt', type: 'date', admin: { readOnly: true } },
  ],
}
