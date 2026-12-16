// 统计事件：只往 GTM 数据层推送，不含姓名、邮箱、电话和需求内容（技术方案 7.3）
import pages from '@/content/analyticsPages.json'
import { analyticsAllowed } from './consent'

export function productContext() {
  const slug = location.pathname.match(/^\/products\/([^/]+)\/?$/)?.[1] ??
    (/^\/contact\/?$/.test(location.pathname) ? new URLSearchParams(location.search).get('product') : null)
  const key = '/products/' + slug + '/'
  return (pages as Record<string, string[]>)[key]?.[0] ?? 'unassigned'
}

export function confirmedLead(status: number, response: { ok?: boolean; leadEligible?: boolean; inquiryRef?: string }) {
  return status === 201 && response.ok === true && response.leadEligible === true && Boolean(response.inquiryRef)
}

type DataLayerEvent = { event: string } & Record<string, string | number | boolean | undefined>

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
}

export function track(event: string, params: Record<string, string | number | boolean | undefined> = {}): void {
  if (typeof window === 'undefined') return
  try {
    if (!analyticsAllowed()) return
    window.dataLayer = window.dataLayer || []
    const payload: DataLayerEvent = { event, product_id: productContext(), form_source: '', ...params }
    window.dataLayer.push(payload)
  } catch {
    // Analytics must never interrupt an inquiry or navigation.
  }
}
