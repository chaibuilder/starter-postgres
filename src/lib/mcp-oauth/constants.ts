export const OAUTH_CLIENT_ID_PREFIX = 'chai_cid_'
export const OAUTH_CLIENT_SECRET_PREFIX = 'chai_cs_'
export const OAUTH_ACCESS_TOKEN_PREFIX = 'chai_oat_'
export const OAUTH_REFRESH_TOKEN_PREFIX = 'chai_ort_'

/** Authorization code lifetime: 5 minutes (OAuth 2.1 recommends <= 10 min). */
export const OAUTH_CODE_TTL_SECONDS = 5 * 60

/** Access token lifetime: 1 hour. Clients refresh seamlessly via `refresh_token`. */
export const OAUTH_ACCESS_TOKEN_TTL_SECONDS = 60 * 60

/** Refresh token lifetime: 30 days (rotated on every refresh). */
export const OAUTH_REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60

export const OAUTH_GRANT_TYPES = ['authorization_code', 'refresh_token'] as const
export type OAuthGrantType = (typeof OAUTH_GRANT_TYPES)[number]

export const OAUTH_RESPONSE_TYPES = ['code'] as const
export type OAuthResponseType = (typeof OAUTH_RESPONSE_TYPES)[number]

export const OAUTH_TOKEN_AUTH_METHODS = [
  'none',
  'client_secret_post',
  'client_secret_basic',
] as const
export type OAuthTokenAuthMethod = (typeof OAUTH_TOKEN_AUTH_METHODS)[number]

export const OAUTH_CODE_CHALLENGE_METHODS = ['S256'] as const

export const MCP_ENDPOINT_PATH = '/api/mcp'
export const OAUTH_PROTECTED_RESOURCE_METADATA_PATH =
  '/.well-known/oauth-protected-resource/api/mcp'
export const OAUTH_AUTHORIZATION_SERVER_METADATA_PATH =
  '/.well-known/oauth-authorization-server'
export const OAUTH_AUTHORIZE_PATH = '/oauth/authorize'
export const OAUTH_TOKEN_PATH = '/api/oauth/token'
export const OAUTH_REGISTER_PATH = '/api/oauth/register'
export const OAUTH_REVOKE_PATH = '/api/oauth/revoke'

export const OAUTH_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, MCP-Protocol-Version',
  'Access-Control-Max-Age': '86400',
}

export const MCP_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
  'Access-Control-Max-Age': '86400',
}

export function oauthJsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      Pragma: 'no-cache',
      ...OAUTH_CORS_HEADERS,
      ...init.headers,
    },
  })
}

export function oauthErrorResponse(
  error: string,
  errorDescription: string,
  status = 400,
  extraHeaders?: Record<string, string>,
): Response {
  return oauthJsonResponse(
    {
      error,
      error_description: errorDescription,
    },
    { status, headers: extraHeaders },
  )
}
