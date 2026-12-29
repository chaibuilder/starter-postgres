'use server'

import { cookies, headers } from 'next/headers'
import { getPayload } from 'payload'
import config from '@payload-config'
import {
  createAuthorizationCode,
  getActiveOAuthClient,
  getOAuthOriginFromHeaders,
  getRequiredAppId,
  isAllowedMcpResource,
  resolveOAuthUserAccess,
  resolveRequestedScope,
  userCanEditSite,
  type OAuthScope,
} from '@/lib/mcp-oauth'

const PAYLOAD_COOKIE_NAME = 'payload-token'
const PKCE_CHALLENGE_RE = /^[A-Za-z0-9\-_]{43,128}$/

export type SignInResult = { ok: true } | { ok: false; error: string }

export type DecisionInput = {
  decision: 'approve' | 'deny'
  clientId: string
  redirectUri: string
  codeChallenge: string
  codeChallengeMethod: string
  state?: string
  requestedScope: OAuthScope
  grantedScope?: OAuthScope
  resource?: string
}

export type DecisionResult =
  | { ok: true; redirectUrl: string }
  | { ok: false; error: string }

function buildCallbackUrl(redirectUri: string, params: Record<string, string | undefined>): string {
  const url = new URL(redirectUri)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      url.searchParams.set(key, value)
    }
  }
  return url.toString()
}

async function isHttpsRequest(): Promise<boolean> {
  const h = await headers()
  const forwardedProto = h.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase()
  if (forwardedProto) return forwardedProto === 'https'
  const host = (h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0]?.trim()
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(host)) {
    return false
  }
  return process.env.NEXT_PUBLIC_SERVER_URL?.startsWith('https://') ?? false
}

/**
 * Sign into the site's Payload user account right from `/oauth/authorize` and set the
 * standard HTTP-only `payload-token` cookie so the consent step can proceed without
 * losing OAuth query parameters across admin redirects.
 */
export async function signInForOAuth(input: {
  email: string
  password: string
}): Promise<SignInResult> {
  const email = input.email.trim().toLowerCase()
  const password = input.password

  if (!email || !password) {
    return { ok: false, error: 'Enter your email address and password.' }
  }

  try {
    const payload = await getPayload({ config })
    const result = await payload.login({
      collection: 'users',
      data: { email, password },
    })

    if (!result.token) {
      return { ok: false, error: 'Invalid email or password.' }
    }

    const cookieStore = await cookies()
    const maxAge =
      typeof result.exp === 'number'
        ? Math.max(60, result.exp - Math.floor(Date.now() / 1000))
        : 7200

    cookieStore.set(PAYLOAD_COOKIE_NAME, result.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: await isHttpsRequest(),
      path: '/',
      maxAge,
    })

    return { ok: true }
  } catch {
    return { ok: false, error: 'Invalid email or password.' }
  }
}

/** Clear the browser's Payload session cookie so the user can switch accounts on `/oauth/authorize`. */
export async function signOutForOAuth(): Promise<{ ok: true }> {
  const cookieStore = await cookies()
  cookieStore.delete(PAYLOAD_COOKIE_NAME)
  return { ok: true }
}

/**
 * Re-validates the authenticated Payload session, `app_users` membership, OAuth client,
 * exact `redirect_uri`, PKCE challenge, and scope server-side before minting a single-use
 * authorization code (or returning an `access_denied` callback URL).
 */
export async function completeOAuthDecision(input: DecisionInput): Promise<DecisionResult> {
  let appId: string
  try {
    appId = getRequiredAppId()
  } catch {
    return { ok: false, error: 'This site has not completed setup yet.' }
  }

  const client = await getActiveOAuthClient(input.clientId, { appId })
  if (!client || !client.redirectUris.includes(input.redirectUri)) {
    return { ok: false, error: 'Invalid OAuth client or redirect URI.' }
  }

  if (input.decision === 'deny') {
    return {
      ok: true,
      redirectUrl: buildCallbackUrl(input.redirectUri, {
        error: 'access_denied',
        error_description: 'The user denied the authorization request.',
        state: input.state,
      }),
    }
  }

  if (input.codeChallengeMethod !== 'S256' || !PKCE_CHALLENGE_RE.test(input.codeChallenge)) {
    return {
      ok: true,
      redirectUrl: buildCallbackUrl(input.redirectUri, {
        error: 'invalid_request',
        error_description: 'A valid PKCE S256 code_challenge is required.',
        state: input.state,
      }),
    }
  }

  const h = await headers()
  const origin = getOAuthOriginFromHeaders(h)

  if (input.resource && !isAllowedMcpResource(input.resource, origin)) {
    return {
      ok: true,
      redirectUrl: buildCallbackUrl(input.redirectUri, {
        error: 'invalid_target',
        error_description: 'Requested resource does not match this MCP server.',
        state: input.state,
      }),
    }
  }

  const cookieStore = await cookies()
  const token = cookieStore.get(PAYLOAD_COOKIE_NAME)?.value
  if (!token) {
    return { ok: false, error: 'Your session expired. Please sign in again.' }
  }

  const payload = await getPayload({ config })
  const authHeaders = new Headers()
  authHeaders.set('Authorization', `JWT ${token}`)
  const { user } = await payload.auth({ headers: authHeaders })
  if (!user) {
    return { ok: false, error: 'Your session expired. Please sign in again.' }
  }

  const userId = String(user.id)
  const access = await resolveOAuthUserAccess(appId, userId)
  if (!access || access.permissions.length === 0) {
    return {
      ok: false,
      error: 'Your account does not have active access to this site.',
    }
  }

  const requestedScope = resolveRequestedScope(input.requestedScope)
  const requestedOrChosen = input.grantedScope
    ? resolveRequestedScope(input.grantedScope)
    : requestedScope

  // Never widen beyond what the client requested or what the user's role can perform.
  let finalScope: OAuthScope = requestedOrChosen
  if (requestedScope === 'mcp:read' || !userCanEditSite(access.permissions)) {
    finalScope = 'mcp:read'
  }

  const { code } = await createAuthorizationCode(
    {
      clientId: client.clientId,
      userId,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
      scope: finalScope,
      resource: input.resource || null,
    },
    { appId },
  )

  return {
    ok: true,
    redirectUrl: buildCallbackUrl(input.redirectUri, {
      code,
      state: input.state,
    }),
  }
}
