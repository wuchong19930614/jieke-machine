// Administrator paths are tracked for payload-totp. Article redirects use the current published slug.
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname
  const slug = pathname.match(/^\/blog\/([a-z0-9-]+)\/?$/)?.[1]
  if (slug) {
    const { getPayloadClient } = await import('@/lib/payload')
    const { getBlogRedirect } = await import('@/lib/server/blogPublic')
    const target = await getBlogRedirect(await getPayloadClient(), slug)
    if (target) {
      const location = request.nextUrl.clone()
      location.pathname = target
      return NextResponse.redirect(location, 301)
    }
    if (!pathname.endsWith('/')) {
      const location = request.nextUrl.clone()
      location.pathname = pathname + '/'
      return NextResponse.redirect(location, 308)
    }
    return NextResponse.next()
  }

  const response = NextResponse.next()
  response.headers.append('x-pathname', pathname)
  return response
}

export const config = {
  matcher: ['/admin/:path*', '/blog/:slug'],
}
