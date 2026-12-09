import { type CollectionConfig } from 'payload'

import { revalidate, PATHS } from '@/hooks/revalidate'
import { denyAll, isAdmin } from '@/access'
import { normalizeBlogSlug } from '@/lib/blogEditorial'
import { blogWriter } from '@/lib/server/blogAccess'

export const BlogCategories: CollectionConfig = {
  slug: 'blog-categories',
  admin: { useAsTitle: 'name', group: 'Blog' },
  access: { create: isAdmin, update: isAdmin, read: blogWriter, delete: denyAll },
  hooks: { afterChange: [({ doc, req }) => {
    revalidate(req, [{ path: '/blog', type: 'layout' }, PATHS.sitemap])
    return doc
  }] },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug', type: 'text', required: true, unique: true,
      validate: (value: unknown) => (typeof value === 'string' && normalizeBlogSlug(value) === value) || 'Enter a lowercase URL slug.',
    },
    { name: 'description', type: 'textarea', required: true },
    { name: 'sortOrder', type: 'number', defaultValue: 0 },
    { name: 'enabled', type: 'checkbox', defaultValue: false },
    { name: 'allowIndexing', type: 'checkbox', defaultValue: false },
    { name: 'seoTitle', type: 'text' },
    { name: 'seoDescription', type: 'textarea' },
  ],
}
