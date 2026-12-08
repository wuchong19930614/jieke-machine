import { lexicalEditor, UploadFeature } from '@payloadcms/richtext-lexical'
import { APIError, type CollectionConfig } from 'payload'

import { denyAll } from '@/access'
import { previewUrl } from '@/lib/previewPath'
import { getBlogPlan, normalizeBlogSlug } from '@/lib/blogEditorial'
import { blogWriter, guardBlogStorage, isBlogPublication } from '@/lib/server/blogAccess'

export const BlogPosts: CollectionConfig = {
  slug: 'blog-posts',
  admin: {
    group: 'Blog', useAsTitle: 'title', defaultColumns: ['title', 'articleId', 'slug', 'updatedAt'],
    components: { edit: {
      PublishButton: '@/admin/components/BlogEditorialField#HideGenericBlogPublication',
      UnpublishButton: '@/admin/components/BlogEditorialField#HideGenericBlogPublication',
    } },
    preview: (doc) => typeof doc.slug === 'string' ? previewUrl({ collection: 'blog-posts', slug: doc.slug }) : null,
  },
  access: { create: blogWriter, update: blogWriter, read: blogWriter, readVersions: blogWriter, delete: denyAll },
  versions: { maxPerDoc: 0, drafts: { validate: true } },
  hooks: {
    beforeOperation: [guardBlogStorage],
    beforeChange: [async ({ data, req }) => {
      if (isBlogPublication(req)) return data
      const { docs: [claim] } = await req.payload.find({
        collection: 'blog-slug-claims', where: { slug: { equals: data.slug } }, depth: 0, limit: 1, req,
      })
      if (claim && claim.articleId !== data.articleId) throw new APIError('SLUG_CONFLICT', 409)
      if (!claim) await req.payload.create({
        collection: 'blog-slug-claims', data: { slug: data.slug, articleId: data.articleId, status: 'draft' }, req,
      })
      await req.payload.delete({
        collection: 'blog-slug-claims',
        where: { articleId: { equals: data.articleId }, status: { equals: 'draft' }, slug: { not_equals: data.slug } }, req,
      })
      return data
    }],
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
    { name: 'editorial', type: 'ui', admin: { components: { Field: '@/admin/components/BlogEditorialField#BlogEditorialField' } } },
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
    {
      name: 'content', type: 'richText',
      editor: lexicalEditor({
        features: ({ rootFeatures }) => [
          ...rootFeatures.filter((feature) => feature.key !== 'upload'),
          UploadFeature({ enabledCollections: ['media'], collections: { media: { fields: [
            { name: 'decorative', type: 'checkbox', label: '纯装饰图片' },
            { name: 'alt', type: 'text', label: '此位置的图片描述', admin: { condition: (_: unknown, data: { decorative?: boolean }) => !data?.decorative } },
          ] } } }),
        ],
      }),
    },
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
