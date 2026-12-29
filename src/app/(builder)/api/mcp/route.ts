import { getChaiBuilder } from '@/chaibuilder.server'
import {
  delegatedPermissionsForScope,
  extractOAuthAccessToken,
  getOAuthOrigin,
  getOAuthOriginFromHeaders,
  MCP_CORS_HEADERS,
  OAUTH_PROTECTED_RESOURCE_METADATA_PATH,
  resolveOAuthUserAccess,
  verifyOAuthAccessToken,
} from '@/lib/mcp-oauth'
import { createChaiMcpRouteHandlers } from 'chaipro/mcp'
import type { ChaiIncomingRequest } from 'chaipro/nextjs/server'

type ChaiMcpRouteOptions = Parameters<typeof createChaiMcpRouteHandlers>[0]

function stripAuthorization(request: ChaiIncomingRequest): ChaiIncomingRequest {
  return {
    ...request,
    headers: {
      get: (name: string) =>
        name.toLowerCase() === 'authorization' ? null : request.headers.get(name),
    },
    cookies: { get: () => undefined },
  }
}

function withCorsHeaders(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [key, value] of Object.entries(MCP_CORS_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value)
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

async function resolveMcpChaiBuilder(request: ChaiIncomingRequest) {
  const oauthToken = extractOAuthAccessToken(request.headers.get('authorization'))
  if (!oauthToken) {
    // Existing Payload API key / JWT bearer authentication path.
    return getChaiBuilder({}, request)
  }

  // OAuth 2.1 access tokens are strictly audience-bound to `/api/mcp` and never fall back
  // to Payload cookies or API keys.
  const baseCb = await getChaiBuilder({}, stripAuthorization(request))
  const origin = getOAuthOriginFromHeaders(request.headers, request.url)
  const verified = await verifyOAuthAccessToken({
    token: oauthToken,
    appId: baseCb.context.appId,
    origin,
  })

  if (!verified) {
    return baseCb
  }

  const access = await resolveOAuthUserAccess(baseCb.context.appId, verified.userId)
  if (!access) {
    return {
      ...baseCb,
      context: Object.freeze({
        ...baseCb.context,
        userId: verified.userId,
        role: null,
        permissions: null,
      }),
    }
  }

  return {
    ...baseCb,
    context: Object.freeze({
      ...baseCb.context,
      userId: verified.userId,
      role: access.role,
      permissions: access.permissions,
      delegatedPermissions: delegatedPermissionsForScope(verified.scope),
      surface: 'mcp' as const,
    }),
  }
}

/**
 * Model Context Protocol (MCP) endpoint for this site, mounted at `/api/mcp`.
 *
 * Point an MCP client (Claude, Cursor, VS Code, ChatGPT, …) at `<your-site>/api/mcp`.
 * Supports both:
 * - **OAuth 2.1 (PKCE + Dynamic Client Registration)**: unauthenticated requests return a
 *   401 with `resource_metadata` pointing to RFC 9728 discovery so clients connect via
 *   browser sign-in and consent at `/oauth/authorize` out of the box.
 * - **Payload API keys**: send `Authorization: Bearer <api-key>` for headless or scripted clients.
 *
 * In both cases cookies are stripped so an open admin tab can never drive tool calls, and the
 * agent acts strictly within the authorizing user's `app_users` permissions (and any scope
 * ceiling chosen at consent).
 *
 * @see https://www.chaibuilder.com/docs/ai/mcp-setup
 */
const handlers = createChaiMcpRouteHandlers({
  serverInfo: {
    name: 'chaibuilder',
    version: '1.0.0',
  },
  resourceMetadataUrl: (request) =>
    `${getOAuthOrigin(request)}${OAUTH_PROTECTED_RESOURCE_METADATA_PATH}`,
  // The instance is typed against this app's resolved config; the MCP handler only needs the
  // shared `ChaiBuilderInstance<any>` surface, so we widen the resolver to its expected type.
  getChaiBuilder: resolveMcpChaiBuilder as ChaiMcpRouteOptions['getChaiBuilder'],
  // Log why a request was refused (never the token or key itself) so failing connections can
  // be diagnosed from server logs.
  onAuthFailure: ({ reason, request, userId, missingPermission }) => {
    const authHeader = request.headers.get('authorization')
    const isOAuthToken = Boolean(extractOAuthAccessToken(authHeader))
    let cause: string
    if (reason === 'forbidden') {
      cause = `user ${userId} lacks the "${missingPermission}" permission`
    } else if (!authHeader) {
      cause = 'no Authorization header was sent (advertising OAuth resource_metadata)'
    } else if (!userId && isOAuthToken) {
      cause = 'the OAuth access token is invalid, expired, or revoked'
    } else if (!userId) {
      cause =
        'the API key did not match any user: check the key, that "Enable API Key" is saved on ' +
        'the user, and that `payload migrate` has been run against this database'
    } else {
      cause = `user ${userId} is not an active member of this site (CHAIBUILDER_APP_KEY)`
    }
    console.warn(`[mcp] Refused ${request.method} /api/mcp: ${cause}.`)
  },
})

export async function GET(request: Request) {
  return withCorsHeaders(await handlers.GET(request))
}

export async function POST(request: Request) {
  return withCorsHeaders(await handlers.POST(request))
}

export async function DELETE(request: Request) {
  return withCorsHeaders(await handlers.DELETE(request))
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: MCP_CORS_HEADERS })
}
