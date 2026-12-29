import { buildOriginURL } from '@/utilities/getURL'
import { MCP_ENDPOINT_PATH } from './constants'

type HeaderLike = { get(name: string): string | null }

/**
 * Derive the public site origin for OAuth metadata and RFC 8707 resource validation.
 * Prefers proxy/request host headers so custom domains, Vercel previews, and localhost
 * ports all match the URL the MCP client connected to.
 */
export function getOAuthOriginFromHeaders(headers: HeaderLike, requestUrl?: string): string {
  const forwardedHost = headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || headers.get('host')?.trim()
  const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim()

  let protocol: string | null = null
  if (requestUrl) {
    try {
      protocol = new URL(requestUrl).protocol
    } catch {
      protocol = null
    }
  }

  if (!forwardedProto && !protocol && host) {
    const isLoopback = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)
    protocol = isLoopback ? 'http:' : 'https:'
  }

  return buildOriginURL({
    host,
    forwardedProto,
    protocol,
  })
}

export function getOAuthOrigin(request: Request): string {
  return getOAuthOriginFromHeaders(request.headers, request.url)
}

export function getMcpResourceUrl(origin: string): string {
  return `${origin.replace(/\/$/, '')}${MCP_ENDPOINT_PATH}`
}

function normalizeUrlForComparison(raw: string): string | null {
  try {
    const url = new URL(raw)
    if (url.hash) return null
    url.pathname = url.pathname.replace(/\/+$/, '') || '/'
    return `${url.origin.toLowerCase()}${url.pathname === '/' ? '' : url.pathname}`
  } catch {
    return null
  }
}

/**
 * RFC 8707 resource indicator check for MCP.
 * Accepts the exact MCP endpoint (`<origin>/api/mcp`) or the site origin (`<origin>`),
 * matching `@modelcontextprotocol/sdk`'s `checkResourceAllowed` semantics.
 */
export function isAllowedMcpResource(resource: string, origin: string): boolean {
  const normalized = normalizeUrlForComparison(resource)
  if (!normalized) return false

  const expectedOrigin = normalizeUrlForComparison(origin)
  const expectedMcp = normalizeUrlForComparison(getMcpResourceUrl(origin))
  return normalized === expectedMcp || normalized === expectedOrigin
}

const DISALLOWED_REDIRECT_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'blob:',
  'about:',
  'mailto:',
  'tel:',
])

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

/**
 * Validate a client redirect URI for OAuth 2.1 + RFC 8252 native MCP clients:
 * - No fragments (`#...`)
 * - `https:` for web / hosted MCP clients (Claude.ai, ChatGPT, etc.)
 * - `http:` ONLY on loopback (`localhost`, `127.0.0.1`, `[::1]`) for CLI/local clients
 * - Safe private-use URI schemes (e.g. `cursor://`, `vscode://`, `claude://`) for desktop apps
 */
export function isValidOAuthRedirectUri(raw: string): boolean {
  if (!raw || raw.length > 2048) return false
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return false
  }

  if (parsed.hash) return false

  const scheme = parsed.protocol.toLowerCase()
  if (DISALLOWED_REDIRECT_SCHEMES.has(scheme)) return false

  if (scheme === 'https:') {
    return Boolean(parsed.hostname)
  }

  if (scheme === 'http:') {
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
  }

  // RFC 8252 §7.1 private-use custom URI scheme (e.g. `cursor://...`, `vscode://...`)
  return /^[a-z][a-z0-9+.-]*:$/.test(scheme)
}

/** Format a friendly display target for the consent screen (host or custom scheme). */
export function describeRedirectUri(raw: string): string {
  try {
    const parsed = new URL(raw)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.host
    }
    return `${parsed.protocol}//${parsed.host || parsed.pathname}`
  } catch {
    return raw
  }
}
