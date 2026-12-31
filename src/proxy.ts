import { NextRequest, NextResponse } from 'next/server'
import { getAdminRoute, isCustomAdminRoute } from '@/utilities/adminRoute'

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (isCustomAdminRoute() && (pathname === '/admin' || pathname.startsWith('/admin/'))) {
    const url = request.nextUrl.clone()
    url.pathname = `${getAdminRoute()}${pathname.slice('/admin'.length)}`
    return NextResponse.redirect(url)
  }

  if (pathname === '/oauth' || pathname.startsWith('/oauth/')) {
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'no-store')
    response.headers.set('Referrer-Policy', 'no-referrer')
    response.headers.set('X-Frame-Options', 'DENY')
    // Clickjacking protection only (OAuth 2.1 §9.7). Deliberately omit `form-action 'self'`:
    // Chromium applies `form-action` to cross-origin redirects back to MCP client callbacks
    // (`https://...`, `http://127.0.0.1:...`, custom URI schemes) and silently blocks them.
    response.headers.set('Content-Security-Policy', "frame-ancestors 'none'")
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)'],
}
