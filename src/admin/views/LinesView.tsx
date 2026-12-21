import { redirect } from 'next/navigation'

// Keep existing bookmarks in the original Products administration.
export function LinesView() {
  redirect('/admin/collections/products/#production-lines')
}
