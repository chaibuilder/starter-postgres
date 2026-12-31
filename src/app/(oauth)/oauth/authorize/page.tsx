import { cookies, headers } from 'next/headers'
import Image from 'next/image'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import config from '@payload-config'
import { isConfigured } from '@/lib/is-configured'
import {
  describeRedirectUri,
  getActiveOAuthClient,
  getOAuthOriginFromHeaders,
  getRequiredAppId,
  getSiteNameForApp,
  isAllowedMcpResource,
  resolveOAuthUserAccess,
  resolveRequestedScope,
  userCanEditSite,
} from '@/lib/mcp-oauth'
import { AuthorizeClient } from './AuthorizeClient'

export const dynamic = 'force-dynamic'

const PAYLOAD_COOKIE_NAME = 'payload-token'
const PKCE_CHALLENGE_RE = /^[A-Za-z0-9\-_]{43,128}$/

type SearchParams = Record<string, string | string[] | undefined>

function firstParam(params: SearchParams, key: string): string {
  const value = params[key]
  if (Array.isArray(value)) return value[0] ?? ''
  return typeof value === 'string' ? value : ''
}

function buildErrorRedirect(
  redirectUri: string,
  error: string,
  description: string,
  state?: string,
): string {
  const url = new URL(redirectUri)
  url.searchParams.set('error', error)
  url.searchParams.set('error_description', description)
  if (state) url.searchParams.set('state', state)
  return url.toString()
}

function ErrorCard({ title, message }: { title: string; message: string }) {
  return (
    <main className="oauth-shell">
      <div className="oauth-card">
        <div className="oauth-brand">
          <Image src="/favicon.svg" alt="ChaiBuilder" width={28} height={28} unoptimized />
          <span className="oauth-brand-name">ChaiBuilder MCP</span>
        </div>
        <h1 className="oauth-title">{title}</h1>
        <p className="oauth-subtitle">{message}</p>
      </div>
    </main>
  )
}

export default async function OAuthAuthorizePage(props: {
  searchParams: Promise<SearchParams>
}) {
  if (!isConfigured()) {
    return (
      <ErrorCard
        title="Site not configured yet"
        message="Set DATABASE_URL, PAYLOAD_SECRET, and CHAIBUILDER_APP_KEY before connecting an MCP client."
      />
    )
  }

  const params = await props.searchParams
  const clientId = firstParam(params, 'client_id').trim()
  const redirectUri = firstParam(params, 'redirect_uri').trim()
  const responseType = firstParam(params, 'response_type').trim()
  const codeChallenge = firstParam(params, 'code_challenge').trim()
  const codeChallengeMethod = firstParam(params, 'code_challenge_method').trim()
  const state = firstParam(params, 'state')
  const rawScope = firstParam(params, 'scope')
  const resource = firstParam(params, 'resource').trim()

  // OAuth 2.1 §2.3.1: never redirect back to an unverified client_id or redirect_uri.
  if (!clientId || !redirectUri) {
    return (
      <ErrorCard
        title="Invalid authorization request"
        message="The MCP client did not provide both client_id and redirect_uri."
      />
    )
  }

  const appId = getRequiredAppId()
  const client = await getActiveOAuthClient(clientId, { appId })
  if (!client) {
    return (
      <ErrorCard
        title="Unknown MCP client"
        message="This client is not registered with this site. Reconnect from your MCP client so it can register automatically."
      />
    )
  }

  if (!client.redirectUris.includes(redirectUri)) {
    return (
      <ErrorCard
        title="Invalid redirect URI"
        message="The redirect_uri does not match any URI registered for this MCP client."
      />
    )
  }

  // Client and redirect_uri are verified — subsequent OAuth errors redirect back per RFC 6749.
  if (responseType !== 'code') {
    redirect(
      buildErrorRedirect(
        redirectUri,
        'unsupported_response_type',
        'Only response_type=code is supported.',
        state,
      ),
    )
  }

  if (!codeChallenge || !PKCE_CHALLENGE_RE.test(codeChallenge)) {
    redirect(
      buildErrorRedirect(
        redirectUri,
        'invalid_request',
        'A valid PKCE code_challenge is required.',
        state,
      ),
    )
  }

  if (codeChallengeMethod !== 'S256') {
    redirect(
      buildErrorRedirect(
        redirectUri,
        'invalid_request',
        'PKCE code_challenge_method must be S256.',
        state,
      ),
    )
  }

  const h = await headers()
  const origin = getOAuthOriginFromHeaders(h)
  if (resource && !isAllowedMcpResource(resource, origin)) {
    redirect(
      buildErrorRedirect(
        redirectUri,
        'invalid_target',
        'The requested resource does not match this MCP server.',
        state,
      ),
    )
  }

  const requestedScope = resolveRequestedScope(rawScope)
  const siteName = await getSiteNameForApp(appId)
  const commonProps = {
    siteName,
    clientId: client.clientId,
    clientName: client.clientName,
    redirectUri,
    redirectDisplay: describeRedirectUri(redirectUri),
    codeChallenge,
    codeChallengeMethod,
    state: state || undefined,
    requestedScope,
    resource: resource || undefined,
  }

  const cookieStore = await cookies()
  const token = cookieStore.get(PAYLOAD_COOKIE_NAME)?.value
  let user: { id: string | number; email?: string | null } | null = null

  if (token) {
    try {
      const payload = await getPayload({ config })
      const authHeaders = new Headers()
      authHeaders.set('Authorization', `JWT ${token}`)
      const result = await payload.auth({ headers: authHeaders })
      if (result.user) {
        user = result.user
      }
    } catch {
      user = null
    }
  }

  if (!user) {
    return (
      <main className="oauth-shell">
        <AuthorizeClient {...commonProps} mode="login" />
      </main>
    )
  }

  const userId = String(user.id)
  const userEmail = typeof user.email === 'string' && user.email ? user.email : userId
  const access = await resolveOAuthUserAccess(appId, userId)

  if (!access || access.permissions.length === 0) {
    return (
      <main className="oauth-shell">
        <AuthorizeClient {...commonProps} mode="no-access" userEmail={userEmail} />
      </main>
    )
  }

  return (
    <main className="oauth-shell">
      <AuthorizeClient
        {...commonProps}
        mode="consent"
        userEmail={userEmail}
        userRole={access.role}
        canEdit={userCanEditSite(access.permissions)}
      />
    </main>
  )
}
