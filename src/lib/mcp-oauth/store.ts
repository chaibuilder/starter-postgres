import { randomUUID } from 'node:crypto'
import { and, eq, isNull, lt, or } from 'drizzle-orm'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { resolveChaiAppUserAccess } from 'chaipro/nextjs/server'
import {
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_ACCESS_TOKEN_TTL_SECONDS,
  OAUTH_CLIENT_ID_PREFIX,
  OAUTH_CLIENT_SECRET_PREFIX,
  OAUTH_CODE_TTL_SECONDS,
  OAUTH_GRANT_TYPES,
  OAUTH_REFRESH_TOKEN_PREFIX,
  OAUTH_REFRESH_TOKEN_TTL_SECONDS,
  OAUTH_RESPONSE_TYPES,
  OAUTH_TOKEN_AUTH_METHODS,
  type OAuthGrantType,
  type OAuthResponseType,
  type OAuthTokenAuthMethod,
} from './constants'
import { constantTimeEqual, generateOAuthToken, sha256Hex, verifyPkceS256 } from './crypto'
import { isAllowedMcpResource, isValidOAuthRedirectUri } from './origin'
import { resolveRefreshedScope, resolveRequestedScope, type OAuthScope } from './scopes'
import { mcpOauthClients, mcpOauthCodes, mcpOauthTokens } from './schema'

export type OAuthDb = NodePgDatabase<Record<string, never>>

export type OAuthClientRecord = typeof mcpOauthClients.$inferSelect

export type RegisterClientInput = {
  redirect_uris?: unknown
  client_name?: unknown
  client_uri?: unknown
  logo_uri?: unknown
  token_endpoint_auth_method?: unknown
  grant_types?: unknown
  response_types?: unknown
  scope?: unknown
}

export type RegisterClientResult =
  | {
      ok: true
      client: {
        client_id: string
        client_secret?: string
        client_id_issued_at: number
        client_secret_expires_at?: number
        client_name: string
        redirect_uris: string[]
        grant_types: string[]
        response_types: string[]
        token_endpoint_auth_method: OAuthTokenAuthMethod
        scope?: string
        client_uri?: string
        logo_uri?: string
      }
    }
  | { ok: false; error: string; description: string }

export type TokenExchangeResult =
  | {
      ok: true
      tokens: {
        access_token: string
        token_type: 'Bearer'
        expires_in: number
        refresh_token: string
        scope: OAuthScope
      }
    }
  | { ok: false; error: string; description: string; status?: number }

export type VerifiedAccessToken = {
  tokenId: string
  userId: string
  clientId: string
  scope: OAuthScope
  resource: string | null
}

/** Lazy import avoids circular module graphs between config, payload, and server handles. */
async function getDefaultDb(): Promise<OAuthDb> {
  const { getChaiBuilder } = await import('@/chaibuilder.server')
  const cb = await getChaiBuilder()
  return cb.db as unknown as OAuthDb
}

export function getRequiredAppId(): string {
  const appId = process.env.CHAIBUILDER_APP_KEY?.trim()
  if (!appId) {
    throw new Error('CHAIBUILDER_APP_KEY is not configured')
  }
  return appId
}

function parseOptionalHttpUrl(raw: unknown): string | null | 'invalid' {
  if (raw === undefined || raw === null || raw === '') return null
  if (typeof raw !== 'string' || raw.length > 2048) return 'invalid'
  try {
    const parsed = new URL(raw)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return 'invalid'
    return parsed.toString()
  } catch {
    return 'invalid'
  }
}

export async function registerOAuthClient(
  input: RegisterClientInput,
  opts: { appId?: string; db?: OAuthDb } = {},
): Promise<RegisterClientResult> {
  if (!Array.isArray(input.redirect_uris) || input.redirect_uris.length === 0) {
    return {
      ok: false,
      error: 'invalid_redirect_uri',
      description: 'redirect_uris must be a non-empty array of valid redirect URIs.',
    }
  }
  if (input.redirect_uris.length > 10) {
    return {
      ok: false,
      error: 'invalid_redirect_uri',
      description: 'At most 10 redirect_uris may be registered per client.',
    }
  }

  const redirectUris: string[] = []
  for (const item of input.redirect_uris) {
    if (typeof item !== 'string' || !isValidOAuthRedirectUri(item)) {
      return {
        ok: false,
        error: 'invalid_redirect_uri',
        description: `Invalid or disallowed redirect URI: ${String(item)}`,
      }
    }
    if (!redirectUris.includes(item)) {
      redirectUris.push(item)
    }
  }

  const rawAuthMethod =
    input.token_endpoint_auth_method === undefined ? 'none' : input.token_endpoint_auth_method
  if (
    typeof rawAuthMethod !== 'string' ||
    !(OAUTH_TOKEN_AUTH_METHODS as readonly string[]).includes(rawAuthMethod)
  ) {
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: `Unsupported token_endpoint_auth_method. Supported: ${OAUTH_TOKEN_AUTH_METHODS.join(', ')}.`,
    }
  }
  const tokenEndpointAuthMethod = rawAuthMethod as OAuthTokenAuthMethod

  const rawGrantTypes =
    input.grant_types === undefined ? [...OAUTH_GRANT_TYPES] : input.grant_types
  if (
    !Array.isArray(rawGrantTypes) ||
    rawGrantTypes.length === 0 ||
    !rawGrantTypes.every(
      (g): g is OAuthGrantType =>
        typeof g === 'string' && (OAUTH_GRANT_TYPES as readonly string[]).includes(g),
    )
  ) {
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: `Unsupported grant_types. Supported: ${OAUTH_GRANT_TYPES.join(', ')}.`,
    }
  }
  const grantTypes = [...new Set(rawGrantTypes)]

  const rawResponseTypes =
    input.response_types === undefined ? [...OAUTH_RESPONSE_TYPES] : input.response_types
  if (
    !Array.isArray(rawResponseTypes) ||
    rawResponseTypes.length === 0 ||
    !rawResponseTypes.every(
      (r): r is OAuthResponseType =>
        typeof r === 'string' && (OAUTH_RESPONSE_TYPES as readonly string[]).includes(r),
    )
  ) {
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: `Unsupported response_types. Supported: ${OAUTH_RESPONSE_TYPES.join(', ')}.`,
    }
  }
  const responseTypes = [...new Set(rawResponseTypes)]

  const clientName =
    typeof input.client_name === 'string' && input.client_name.trim()
      ? input.client_name.trim().slice(0, 120)
      : 'MCP Client'

  const clientUri = parseOptionalHttpUrl(input.client_uri)
  if (clientUri === 'invalid') {
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: 'client_uri must be a valid http(s) URL.',
    }
  }

  const logoUri = parseOptionalHttpUrl(input.logo_uri)
  if (logoUri === 'invalid') {
    return {
      ok: false,
      error: 'invalid_client_metadata',
      description: 'logo_uri must be a valid http(s) URL.',
    }
  }

  const scope =
    typeof input.scope === 'string' && input.scope.trim() ? input.scope.trim().slice(0, 256) : null

  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())

  const clientId = generateOAuthToken(OAUTH_CLIENT_ID_PREFIX, 18)
  const isConfidential = tokenEndpointAuthMethod !== 'none'
  const clientSecret = isConfidential ? generateOAuthToken(OAUTH_CLIENT_SECRET_PREFIX, 32) : undefined
  const clientSecretHash = clientSecret ? sha256Hex(clientSecret) : null
  const issuedAt = Math.floor(Date.now() / 1000)

  await db.insert(mcpOauthClients).values({
    app: appId,
    clientId,
    clientSecretHash,
    clientName,
    clientUri,
    logoUri,
    redirectUris,
    grantTypes,
    responseTypes,
    tokenEndpointAuthMethod,
    scope,
  })

  return {
    ok: true,
    client: {
      client_id: clientId,
      ...(clientSecret ? { client_secret: clientSecret, client_secret_expires_at: 0 } : {}),
      client_id_issued_at: issuedAt,
      client_name: clientName,
      redirect_uris: redirectUris,
      grant_types: grantTypes,
      response_types: responseTypes,
      token_endpoint_auth_method: tokenEndpointAuthMethod,
      ...(scope ? { scope } : {}),
      ...(clientUri ? { client_uri: clientUri } : {}),
      ...(logoUri ? { logo_uri: logoUri } : {}),
    },
  }
}

export async function getActiveOAuthClient(
  clientId: string,
  opts: { appId?: string; db?: OAuthDb } = {},
): Promise<OAuthClientRecord | null> {
  if (!clientId) return null
  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())

  const rows = await db
    .select()
    .from(mcpOauthClients)
    .where(
      and(
        eq(mcpOauthClients.clientId, clientId),
        eq(mcpOauthClients.app, appId),
        isNull(mcpOauthClients.revokedAt),
      ),
    )
    .limit(1)

  return rows[0] ?? null
}

function decodeFormUrlComponent(value: string): string {
  try {
    return decodeURIComponent(value.replace(/\+/g, ' '))
  } catch {
    return value
  }
}

/**
 * Authenticate the calling OAuth client on `/api/oauth/token` or `/api/oauth/revoke`.
 * Supports `client_secret_basic` (RFC 6749 §2.3.1), `client_secret_post`, and public `none`.
 */
export async function authenticateOAuthClient(
  params: {
    authorizationHeader: string | null
    bodyClientId?: string | null
    bodyClientSecret?: string | null
  },
  opts: { appId?: string; db?: OAuthDb } = {},
): Promise<
  | { ok: true; client: OAuthClientRecord }
  | { ok: false; error: 'invalid_client'; description: string }
> {
  let basicClientId: string | null = null
  let basicClientSecret: string | null = null

  if (params.authorizationHeader?.trim().toLowerCase().startsWith('basic ')) {
    const encoded = params.authorizationHeader.trim().slice(6).trim()
    let decoded: string
    try {
      decoded = Buffer.from(encoded, 'base64').toString('utf8')
    } catch {
      return {
        ok: false,
        error: 'invalid_client',
        description: 'Malformed HTTP Basic authentication header.',
      }
    }
    const separator = decoded.indexOf(':')
    if (separator === -1) {
      return {
        ok: false,
        error: 'invalid_client',
        description: 'Malformed HTTP Basic credentials.',
      }
    }
    basicClientId = decodeFormUrlComponent(decoded.slice(0, separator))
    basicClientSecret = decodeFormUrlComponent(decoded.slice(separator + 1))
  }

  const bodyClientId = params.bodyClientId?.trim() || null
  const bodyClientSecret = params.bodyClientSecret || null

  // RFC 6749 §2.3: clients must not use more than one authentication mechanism.
  if (basicClientId && bodyClientSecret) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Client credentials must not be sent in both Authorization header and body.',
    }
  }
  if (basicClientId && bodyClientId && basicClientId !== bodyClientId) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Mismatched client_id between Authorization header and request body.',
    }
  }

  const clientId = basicClientId ?? bodyClientId
  if (!clientId) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Missing client_id.',
    }
  }

  const client = await getActiveOAuthClient(clientId, opts)
  if (!client) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Unknown or revoked OAuth client.',
    }
  }

  if (client.tokenEndpointAuthMethod === 'none') {
    return { ok: true, client }
  }

  const suppliedSecret = basicClientId ? basicClientSecret : bodyClientSecret
  if (!suppliedSecret || !client.clientSecretHash) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Client authentication failed.',
    }
  }

  const suppliedHash = sha256Hex(suppliedSecret)
  if (!constantTimeEqual(suppliedHash, client.clientSecretHash)) {
    return {
      ok: false,
      error: 'invalid_client',
      description: 'Client authentication failed.',
    }
  }

  return { ok: true, client }
}

export async function createAuthorizationCode(
  input: {
    clientId: string
    userId: string
    redirectUri: string
    codeChallenge: string
    scope: OAuthScope
    resource?: string | null
  },
  opts: { appId?: string; db?: OAuthDb } = {},
): Promise<{ code: string; expiresAt: Date }> {
  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())

  const code = generateOAuthToken('', 32)
  const codeHash = sha256Hex(code)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + OAUTH_CODE_TTL_SECONDS * 1000)

  await db.insert(mcpOauthCodes).values({
    codeHash,
    app: appId,
    clientId: input.clientId,
    userId: input.userId,
    redirectUri: input.redirectUri,
    codeChallenge: input.codeChallenge,
    codeChallengeMethod: 'S256',
    scope: input.scope,
    resource: input.resource ?? null,
    expiresAt,
  })

  // Opportunistic hygiene: prune expired codes without blocking the authorization redirect.
  void db
    .delete(mcpOauthCodes)
    .where(lt(mcpOauthCodes.expiresAt, now))
    .catch(() => {})

  return { code, expiresAt }
}

/**
 * Resolve a user's active ChaiBuilder role and permissions in `app_users`,
 * ensuring the ChaiBuilder DB handle is initialized on cold serverless starts.
 */
export async function resolveOAuthUserAccess(appId: string, userId: string) {
  await getDefaultDb()
  return resolveChaiAppUserAccess({ appId, userId })
}

async function ensureActiveAppMember(appId: string, userId: string): Promise<boolean> {
  const access = await resolveOAuthUserAccess(appId, userId)
  return Boolean(access && access.permissions.length > 0)
}

export async function exchangeAuthorizationCode(
  input: {
    client: OAuthClientRecord
    code: string
    redirectUri: string
    codeVerifier: string
    resource?: string | null
    origin: string
  },
  opts: {
    appId?: string
    db?: OAuthDb
    verifyMembership?: (appId: string, userId: string) => Promise<boolean>
  } = {},
): Promise<TokenExchangeResult> {
  if (!input.code || !input.redirectUri || !input.codeVerifier) {
    return {
      ok: false,
      error: 'invalid_request',
      description: 'code, redirect_uri, and code_verifier are required.',
    }
  }

  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())
  const codeHash = sha256Hex(input.code)
  const now = new Date()

  // Atomically consume the single-use authorization code.
  const consumed = await db
    .update(mcpOauthCodes)
    .set({ consumedAt: now })
    .where(
      and(
        eq(mcpOauthCodes.codeHash, codeHash),
        eq(mcpOauthCodes.app, appId),
        isNull(mcpOauthCodes.consumedAt),
      ),
    )
    .returning()

  const record = consumed[0]
  if (!record) {
    // OAuth 2.1 §4.1.2: if a previously consumed code is replayed, revoke every token
    // that was minted from that authorization code.
    const existing = await db
      .select({ consumedAt: mcpOauthCodes.consumedAt })
      .from(mcpOauthCodes)
      .where(and(eq(mcpOauthCodes.codeHash, codeHash), eq(mcpOauthCodes.app, appId)))
      .limit(1)

    if (existing[0]?.consumedAt) {
      await db
        .update(mcpOauthTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(mcpOauthTokens.sourceCodeHash, codeHash),
            eq(mcpOauthTokens.app, appId),
            isNull(mcpOauthTokens.revokedAt),
          ),
        )
    }

    return {
      ok: false,
      error: 'invalid_grant',
      description: 'Authorization code is invalid or has already been used.',
    }
  }

  if (record.expiresAt.getTime() <= now.getTime()) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'Authorization code has expired.',
    }
  }

  if (record.clientId !== input.client.clientId) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'Authorization code was issued to a different client.',
    }
  }

  if (record.redirectUri !== input.redirectUri) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'redirect_uri does not match the authorization request.',
    }
  }

  if (!verifyPkceS256(input.codeVerifier, record.codeChallenge)) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'PKCE code_verifier verification failed.',
    }
  }

  if (input.resource) {
    if (!isAllowedMcpResource(input.resource, input.origin)) {
      return {
        ok: false,
        error: 'invalid_target',
        description: 'Requested resource does not match this MCP server.',
      }
    }
    if (record.resource && !isAllowedMcpResource(record.resource, input.origin)) {
      return {
        ok: false,
        error: 'invalid_target',
        description: 'Authorization code resource mismatch.',
      }
    }
  }

  const checkMember = opts.verifyMembership ?? ensureActiveAppMember
  if (!(await checkMember(appId, record.userId))) {
    return {
      ok: false,
      error: 'access_denied',
      description: 'User no longer has active access to this site.',
      status: 403,
    }
  }

  const scope = resolveRequestedScope(record.scope)
  const accessToken = generateOAuthToken(OAUTH_ACCESS_TOKEN_PREFIX, 32)
  const refreshToken = generateOAuthToken(OAUTH_REFRESH_TOKEN_PREFIX, 32)
  const familyId = randomUUID()
  const accessExpiresAt = new Date(now.getTime() + OAUTH_ACCESS_TOKEN_TTL_SECONDS * 1000)
  const refreshExpiresAt = new Date(now.getTime() + OAUTH_REFRESH_TOKEN_TTL_SECONDS * 1000)

  await db.insert(mcpOauthTokens).values({
    familyId,
    sourceCodeHash: codeHash,
    app: appId,
    clientId: input.client.clientId,
    userId: record.userId,
    accessTokenHash: sha256Hex(accessToken),
    refreshTokenHash: sha256Hex(refreshToken),
    scope,
    resource: input.resource ?? record.resource ?? null,
    accessExpiresAt,
    refreshExpiresAt,
  })

  return {
    ok: true,
    tokens: {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: OAUTH_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope,
    },
  }
}

export async function refreshOAuthTokens(
  input: {
    client: OAuthClientRecord
    refreshToken: string
    requestedScope?: string | null
    resource?: string | null
    origin: string
  },
  opts: {
    appId?: string
    db?: OAuthDb
    verifyMembership?: (appId: string, userId: string) => Promise<boolean>
  } = {},
): Promise<TokenExchangeResult> {
  if (!input.refreshToken) {
    return {
      ok: false,
      error: 'invalid_request',
      description: 'refresh_token is required.',
    }
  }

  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())
  const refreshHash = sha256Hex(input.refreshToken)
  const now = new Date()

  // Atomically mark the refresh token as rotated to enforce one-time rotation (OAuth 2.1 §4.3.1).
  const rotated = await db
    .update(mcpOauthTokens)
    .set({ rotatedAt: now })
    .where(
      and(
        eq(mcpOauthTokens.refreshTokenHash, refreshHash),
        eq(mcpOauthTokens.app, appId),
        eq(mcpOauthTokens.clientId, input.client.clientId),
        isNull(mcpOauthTokens.rotatedAt),
        isNull(mcpOauthTokens.revokedAt),
      ),
    )
    .returning()

  const previous = rotated[0]
  if (!previous) {
    // Replay detection: if a rotated refresh token is presented again, revoke the whole family.
    const existing = await db
      .select({ familyId: mcpOauthTokens.familyId, rotatedAt: mcpOauthTokens.rotatedAt })
      .from(mcpOauthTokens)
      .where(
        and(eq(mcpOauthTokens.refreshTokenHash, refreshHash), eq(mcpOauthTokens.app, appId)),
      )
      .limit(1)

    if (existing[0]?.rotatedAt) {
      await db
        .update(mcpOauthTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(mcpOauthTokens.familyId, existing[0].familyId),
            eq(mcpOauthTokens.app, appId),
            isNull(mcpOauthTokens.revokedAt),
          ),
        )
    }

    return {
      ok: false,
      error: 'invalid_grant',
      description: 'Refresh token is invalid, expired, or revoked.',
    }
  }

  if (!previous.refreshExpiresAt || previous.refreshExpiresAt.getTime() <= now.getTime()) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'Refresh token has expired.',
    }
  }

  if (input.resource && !isAllowedMcpResource(input.resource, input.origin)) {
    return {
      ok: false,
      error: 'invalid_target',
      description: 'Requested resource does not match this MCP server.',
    }
  }

  const scopeResolution = resolveRefreshedScope(previous.scope, input.requestedScope)
  if (!scopeResolution.ok) {
    return {
      ok: false,
      error: 'invalid_scope',
      description: 'Requested scope exceeds the originally granted scope.',
    }
  }

  const checkMember = opts.verifyMembership ?? ensureActiveAppMember
  if (!(await checkMember(appId, previous.userId))) {
    return {
      ok: false,
      error: 'invalid_grant',
      description: 'User no longer has active access to this site.',
    }
  }

  const accessToken = generateOAuthToken(OAUTH_ACCESS_TOKEN_PREFIX, 32)
  const refreshToken = generateOAuthToken(OAUTH_REFRESH_TOKEN_PREFIX, 32)
  const accessExpiresAt = new Date(now.getTime() + OAUTH_ACCESS_TOKEN_TTL_SECONDS * 1000)
  const refreshExpiresAt = new Date(now.getTime() + OAUTH_REFRESH_TOKEN_TTL_SECONDS * 1000)

  await db.insert(mcpOauthTokens).values({
    familyId: previous.familyId,
    sourceCodeHash: previous.sourceCodeHash,
    app: appId,
    clientId: previous.clientId,
    userId: previous.userId,
    accessTokenHash: sha256Hex(accessToken),
    refreshTokenHash: sha256Hex(refreshToken),
    scope: scopeResolution.scope,
    resource: input.resource ?? previous.resource ?? null,
    accessExpiresAt,
    refreshExpiresAt,
  })

  return {
    ok: true,
    tokens: {
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: OAUTH_ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: refreshToken,
      scope: scopeResolution.scope,
    },
  }
}

export async function verifyOAuthAccessToken(
  input: {
    token: string
    appId: string
    origin: string
  },
  opts: { db?: OAuthDb } = {},
): Promise<VerifiedAccessToken | null> {
  if (!input.token.startsWith(OAUTH_ACCESS_TOKEN_PREFIX)) return null

  const db = opts.db ?? (await getDefaultDb())
  const accessHash = sha256Hex(input.token)
  const now = new Date()

  const rows = await db
    .select({
      tokenId: mcpOauthTokens.id,
      userId: mcpOauthTokens.userId,
      clientId: mcpOauthTokens.clientId,
      scope: mcpOauthTokens.scope,
      resource: mcpOauthTokens.resource,
      accessExpiresAt: mcpOauthTokens.accessExpiresAt,
      tokenRevokedAt: mcpOauthTokens.revokedAt,
      clientRevokedAt: mcpOauthClients.revokedAt,
    })
    .from(mcpOauthTokens)
    .innerJoin(
      mcpOauthClients,
      and(
        eq(mcpOauthClients.clientId, mcpOauthTokens.clientId),
        eq(mcpOauthClients.app, mcpOauthTokens.app),
      ),
    )
    .where(
      and(
        eq(mcpOauthTokens.accessTokenHash, accessHash),
        eq(mcpOauthTokens.app, input.appId),
      ),
    )
    .limit(1)

  const row = rows[0]
  if (!row) return null
  if (row.tokenRevokedAt || row.clientRevokedAt) return null
  if (row.accessExpiresAt.getTime() <= now.getTime()) return null
  if (row.resource && !isAllowedMcpResource(row.resource, input.origin)) return null

  // Best-effort usage timestamp; never fail an authenticated MCP call if this lags.
  void db
    .update(mcpOauthTokens)
    .set({ lastUsedAt: now })
    .where(eq(mcpOauthTokens.id, row.tokenId))
    .catch(() => {})

  return {
    tokenId: row.tokenId,
    userId: row.userId,
    clientId: row.clientId,
    scope: resolveRequestedScope(row.scope),
    resource: row.resource,
  }
}

/** RFC 7009 token revocation. Revoking a refresh token revokes its whole token family. */
export async function revokeOAuthToken(
  input: {
    token: string
    clientId?: string | null
  },
  opts: { appId?: string; db?: OAuthDb } = {},
): Promise<void> {
  if (!input.token) return
  const appId = opts.appId ?? getRequiredAppId()
  const db = opts.db ?? (await getDefaultDb())
  const tokenHash = sha256Hex(input.token)
  const now = new Date()

  const matchConditions = [
    eq(mcpOauthTokens.app, appId),
    or(
      eq(mcpOauthTokens.accessTokenHash, tokenHash),
      eq(mcpOauthTokens.refreshTokenHash, tokenHash),
    ),
  ]
  if (input.clientId) {
    matchConditions.push(eq(mcpOauthTokens.clientId, input.clientId))
  }

  const found = await db
    .select({
      id: mcpOauthTokens.id,
      familyId: mcpOauthTokens.familyId,
      refreshTokenHash: mcpOauthTokens.refreshTokenHash,
    })
    .from(mcpOauthTokens)
    .where(and(...matchConditions))
    .limit(1)

  const row = found[0]
  if (!row) return

  if (row.refreshTokenHash === tokenHash) {
    await db
      .update(mcpOauthTokens)
      .set({ revokedAt: now })
      .where(and(eq(mcpOauthTokens.familyId, row.familyId), eq(mcpOauthTokens.app, appId)))
  } else {
    await db
      .update(mcpOauthTokens)
      .set({ revokedAt: now })
      .where(and(eq(mcpOauthTokens.id, row.id), eq(mcpOauthTokens.app, appId)))
  }
}

/** Read the human-friendly site name from `apps` for the OAuth consent screen. */
export async function getSiteNameForApp(appId: string): Promise<string> {
  try {
    const { getChaiBuilder } = await import('@/chaibuilder.server')
    const cb = await getChaiBuilder()
    const { data } = await cb.safeQuery(({ db, schema }) =>
      db.select({ name: schema.apps.name }).from(schema.apps).where(eq(schema.apps.id, appId)).limit(1),
    )
    const name = data?.[0]?.name
    return typeof name === 'string' && name.trim() ? name.trim() : 'this ChaiBuilder site'
  } catch {
    return 'this ChaiBuilder site'
  }
}
