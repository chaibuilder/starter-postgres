import { isConfigured } from '@/lib/is-configured'
import {
  OAUTH_CORS_HEADERS,
  oauthErrorResponse,
  oauthJsonResponse,
} from '@/lib/mcp-oauth/constants'
import { getOAuthOrigin } from '@/lib/mcp-oauth/origin'
import {
  authenticateOAuthClient,
  exchangeAuthorizationCode,
  refreshOAuthTokens,
} from '@/lib/mcp-oauth/store'

export const dynamic = 'force-dynamic'

const MAX_TOKEN_BODY_BYTES = 16 * 1024

async function parseTokenRequestBody(request: Request): Promise<Record<string, string> | null> {
  let raw: string
  try {
    raw = await request.text()
  } catch {
    return null
  }
  if (Buffer.byteLength(raw, 'utf8') > MAX_TOKEN_BODY_BYTES) return null

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? ''
  if (contentType.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
      const out: Record<string, string> = {}
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v
      }
      return out
    } catch {
      return null
    }
  }

  const params = new URLSearchParams(raw)
  const out: Record<string, string> = {}
  for (const [k, v] of params.entries()) {
    out[k] = v
  }
  return out
}

/**
 * OAuth 2.1 Token Endpoint (`/api/oauth/token`).
 * Supports `authorization_code` (with mandatory PKCE S256) and rotating `refresh_token`.
 */
export async function POST(request: Request) {
  if (!isConfigured()) {
    return oauthErrorResponse(
      'server_error',
      'This ChaiBuilder site is not configured yet (missing DATABASE_URL, PAYLOAD_SECRET, or CHAIBUILDER_APP_KEY).',
      503,
    )
  }

  const params = await parseTokenRequestBody(request)
  if (!params) {
    return oauthErrorResponse(
      'invalid_request',
      'Request body must be application/x-www-form-urlencoded or JSON.',
      400,
    )
  }

  const grantType = params.grant_type
  if (!grantType) {
    return oauthErrorResponse('invalid_request', 'Missing grant_type.', 400)
  }

  const clientAuth = await authenticateOAuthClient({
    authorizationHeader: request.headers.get('authorization'),
    bodyClientId: params.client_id,
    bodyClientSecret: params.client_secret,
  })
  if (!clientAuth.ok) {
    const usesBasic = Boolean(request.headers.get('authorization')?.toLowerCase().startsWith('basic '))
    return oauthErrorResponse(
      clientAuth.error,
      clientAuth.description,
      401,
      usesBasic ? { 'WWW-Authenticate': 'Basic realm="chaibuilder-mcp"' } : undefined,
    )
  }

  const origin = getOAuthOrigin(request)

  try {
    if (grantType === 'authorization_code') {
      const result = await exchangeAuthorizationCode({
        client: clientAuth.client,
        code: params.code ?? '',
        redirectUri: params.redirect_uri ?? '',
        codeVerifier: params.code_verifier ?? '',
        resource: params.resource ?? null,
        origin,
      })
      if (!result.ok) {
        return oauthErrorResponse(result.error, result.description, result.status ?? 400)
      }
      return oauthJsonResponse(result.tokens)
    }

    if (grantType === 'refresh_token') {
      const result = await refreshOAuthTokens({
        client: clientAuth.client,
        refreshToken: params.refresh_token ?? '',
        requestedScope: params.scope ?? null,
        resource: params.resource ?? null,
        origin,
      })
      if (!result.ok) {
        return oauthErrorResponse(result.error, result.description, result.status ?? 400)
      }
      return oauthJsonResponse(result.tokens)
    }

    return oauthErrorResponse(
      'unsupported_grant_type',
      `Grant type "${grantType}" is not supported.`,
      400,
    )
  } catch (error) {
    console.error('[mcp-oauth] Token endpoint failed:', error)
    return oauthErrorResponse('server_error', 'Failed to process token request.', 500)
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: OAUTH_CORS_HEADERS })
}
