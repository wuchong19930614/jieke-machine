import { DefaultTemplate } from '@payloadcms/next/templates'
import { redirect } from 'next/navigation'
import type { AdminViewServerProps } from 'payload'
import { BlogEditor } from './BlogEditor'

export function BlogView({ initPageResult, params, searchParams }: AdminViewServerProps) {
  const { req, locale, permissions, visibleEntities } = initPageResult
  if (!req.user) redirect('/admin/login')
  return <DefaultTemplate i18n={req.i18n} locale={locale} params={params} payload={req.payload}
    permissions={permissions} searchParams={searchParams} user={req.user} visibleEntities={visibleEntities}>
    <BlogEditor />
  </DefaultTemplate>
}
