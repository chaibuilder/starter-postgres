import { isConfigured } from '@/lib/is-configured'
import {
  OAUTH_CORS_HEADERS,
  oauthErrorResponse,
} from '@/lib/mcp-oauth/constants'
import { authenticateOAuthClient, revokeOAuthToken } from '@/lib/mcp-oauth/store'

export const dynamic = 'force-dynamic'

/**
 * RFC 7009 OAuth 2.0 Token Revocation endpoint (`/api/oauth/revoke`).
 * Revokes an access token or refresh token (revoking a refresh token revokes the entire
 * session family). Always returns 200 OK per RFC 7009 §2.2 when the request is valid.
 */
export async function POST(request: Request) {
  if (!isConfigured()) {
    return oauthErrorResponse(
      'server_error',
      'This ChaiBuilder site is not configured yet (missing DATABASE_URL, PAYLOAD_SECRET, or CHAIBUILDER_APP_KEY).',
      503,
    )
  }

  let raw: string
  try {
    raw = await request.text()
  } catch {
    return oauthErrorResponse('invalid_request', 'Unable to read request body.', 400)
  }

  const contentType = request.headers.get('content-type')?.toLowerCase() ?? ''
  let token = ''
  let bodyClientId: string | null = null
  let bodyClientSecret: string | null = null

  if (contentType.includes('application/json')) {
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>
      token = typeof parsed.token === 'string' ? parsed.token : ''
      bodyClientId = typeof parsed.client_id === 'string' ? parsed.client_id : null
      bodyClientSecret = typeof parsed.client_secret === 'string' ? parsed.client_secret : null
    } catch {
      return oauthErrorResponse('invalid_request', 'Invalid JSON body.', 400)
    }
  } else {
    const params = new URLSearchParams(raw)
    token = params.get('token') ?? ''
    bodyClientId = params.get('client_id')
    bodyClientSecret = params.get('client_secret')
  }

  if (!token) {
    return oauthErrorResponse('invalid_request', 'Missing token parameter.', 400)
  }

  const hasClientCredentials = Boolean(request.headers.get('authorization') || bodyClientId)
  let authenticatedClientId: string | null = null
  if (hasClientCredentials) {
    const auth = await authenticateOAuthClient({
      authorizationHeader: request.headers.get('authorization'),
      bodyClientId,
      bodyClientSecret,
    })
    if (!auth.ok) {
      return oauthErrorResponse(auth.error, auth.description, 401)
    }
    authenticatedClientId = auth.client.clientId
  }

  try {
    await revokeOAuthToken({ token, clientId: authenticatedClientId })
    return new Response(null, {
      status: 200,
      headers: {
        'Cache-Control': 'no-store',
        ...OAUTH_CORS_HEADERS,
      },
    })
  } catch (error) {
    console.error('[mcp-oauth] Token revocation failed:', error)
    return oauthErrorResponse('server_error', 'Failed to revoke token.', 500)
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: OAUTH_CORS_HEADERS })
}
