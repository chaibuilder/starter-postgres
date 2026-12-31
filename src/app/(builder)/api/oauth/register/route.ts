import { isConfigured } from '@/lib/is-configured'
import {
  OAUTH_CORS_HEADERS,
  oauthErrorResponse,
  oauthJsonResponse,
} from '@/lib/mcp-oauth/constants'
import { registerOAuthClient, type RegisterClientInput } from '@/lib/mcp-oauth/store'

export const dynamic = 'force-dynamic'

const MAX_REGISTRATION_BODY_BYTES = 16 * 1024

/**
 * RFC 7591 OAuth 2.0 Dynamic Client Registration endpoint (`/api/oauth/register`).
 * MCP clients call this automatically on first connection before redirecting the user
 * to `/oauth/authorize`.
 */
export async function POST(request: Request) {
  if (!isConfigured()) {
    return oauthErrorResponse(
      'server_error',
      'This ChaiBuilder site is not configured yet (missing DATABASE_URL, PAYLOAD_SECRET, or CHAIBUILDER_APP_KEY).',
      503,
    )
  }

  let rawText: string
  try {
    rawText = await request.text()
  } catch {
    return oauthErrorResponse('invalid_client_metadata', 'Unable to read request body.', 400)
  }

  if (Buffer.byteLength(rawText, 'utf8') > MAX_REGISTRATION_BODY_BYTES) {
    return oauthErrorResponse('invalid_client_metadata', 'Registration payload is too large.', 413)
  }

  let body: RegisterClientInput
  try {
    const parsed = JSON.parse(rawText)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return oauthErrorResponse(
        'invalid_client_metadata',
        'Registration body must be a JSON object.',
        400,
      )
    }
    body = parsed as RegisterClientInput
  } catch {
    return oauthErrorResponse('invalid_client_metadata', 'Invalid JSON body.', 400)
  }

  try {
    const result = await registerOAuthClient(body)
    if (!result.ok) {
      return oauthErrorResponse(result.error, result.description, 400)
    }
    return oauthJsonResponse(result.client, { status: 201 })
  } catch (error) {
    console.error('[mcp-oauth] Client registration failed:', error)
    return oauthErrorResponse('server_error', 'Failed to register OAuth client.', 500)
  }
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: OAUTH_CORS_HEADERS })
}
