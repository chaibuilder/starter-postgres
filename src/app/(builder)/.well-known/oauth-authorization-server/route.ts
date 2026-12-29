import { OAUTH_CORS_HEADERS, oauthJsonResponse } from '@/lib/mcp-oauth/constants'
import { buildAuthorizationServerMetadata } from '@/lib/mcp-oauth/metadata'
import { getOAuthOrigin } from '@/lib/mcp-oauth/origin'

export const dynamic = 'force-dynamic'

export function GET(request: Request) {
  const origin = getOAuthOrigin(request)
  return oauthJsonResponse(buildAuthorizationServerMetadata(origin))
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: OAUTH_CORS_HEADERS })
}
