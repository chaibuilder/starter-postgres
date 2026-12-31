// @vitest-environment node
import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getPayload, type Payload } from 'payload'
import {
  OAuthMetadataSchema,
  OAuthProtectedResourceMetadataSchema,
} from '@modelcontextprotocol/sdk/shared/auth.js'
import config from '@/payload.config'
import { openDb } from '@/lib/seed/db'
import { createAppRecord } from '@/lib/seed/create-app-record'
import { GET as getProtectedResourceMcp } from '@/app/(builder)/.well-known/oauth-protected-resource/api/mcp/route'
import { GET as getProtectedResourceRoot } from '@/app/(builder)/.well-known/oauth-protected-resource/route'
import { GET as getAuthServerMetadata } from '@/app/(builder)/.well-known/oauth-authorization-server/route'
import { POST as registerClientRoute } from '@/app/(builder)/api/oauth/register/route'
import { POST as tokenRoute } from '@/app/(builder)/api/oauth/token/route'
import { POST as revokeRoute } from '@/app/(builder)/api/oauth/revoke/route'
import { POST as mcpPost, OPTIONS as mcpOptions } from '@/app/(builder)/api/mcp/route'
import {
  computePkceS256Challenge,
  createAuthorizationCode,
  isValidOAuthRedirectUri,
  OAUTH_ACCESS_TOKEN_PREFIX,
  OAUTH_REFRESH_TOKEN_PREFIX,
} from '@/lib/mcp-oauth'
import { TEST_DATABASE_URL } from '../helpers/postgres'

const ORIGIN = 'https://site.example.com'
const MCP_URL = `${ORIGIN}/api/mcp`

function makePkcePair() {
  const verifier = randomBytes(48).toString('base64url')
  const challenge = computePkceS256Challenge(verifier)
  return { verifier, challenge }
}

async function callMcp(
  method: string,
  token?: string,
  params?: Record<string, unknown>,
): Promise<Response> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    host: 'site.example.com',
    'x-forwarded-proto': 'https',
  }
  if (token) {
    headers.authorization = `Bearer ${token}`
  }
  return mcpPost(
    new Request(MCP_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method,
        ...(params ? { params } : {}),
      }),
    }),
  )
}

async function postForm(
  handler: (req: Request) => Promise<Response>,
  url: string,
  fields: Record<string, string>,
  extraHeaders?: Record<string, string>,
): Promise<Response> {
  return handler(
    new Request(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        host: 'site.example.com',
        'x-forwarded-proto': 'https',
        ...extraHeaders,
      },
      body: new URLSearchParams(fields).toString(),
    }),
  )
}

describe('MCP OAuth 2.1 end-to-end', () => {
  const previousAppKey = process.env.CHAIBUILDER_APP_KEY
  const previousSecret = process.env.PAYLOAD_SECRET

  let payload: Payload
  let appId: string
  let userId: string
  let userApiKey: string

  beforeAll(async () => {
    process.env.PAYLOAD_SECRET = 'test-oauth-secret-key'
    const payloadConfig = await config
    payload = await getPayload({ config: payloadConfig })

    const email = `mcp-oauth-owner-${Date.now()}@example.com`
    const generatedApiKey = `test-payload-key-${randomUUID()}`
    const createdUser = await payload.create({
      collection: 'users',
      data: {
        email,
        password: 'password123',
        enableAPIKey: true,
        apiKey: generatedApiKey,
      },
    })
    userId = String(createdUser.id)
    userApiKey = generatedApiKey

    const dbClient = openDb({ url: TEST_DATABASE_URL })
    try {
      const seeded = await createAppRecord(dbClient, {
        appName: 'OAuth Test Site',
        userId,
      })
      appId = seeded.appId
    } finally {
      dbClient.close()
    }

    process.env.CHAIBUILDER_APP_KEY = appId
  }, 30_000)

  afterAll(() => {
    if (previousAppKey === undefined) delete process.env.CHAIBUILDER_APP_KEY
    else process.env.CHAIBUILDER_APP_KEY = previousAppKey

    if (previousSecret === undefined) delete process.env.PAYLOAD_SECRET
    else process.env.PAYLOAD_SECRET = previousSecret
  })

  it('serves valid RFC 9728 and RFC 8414 discovery metadata', async () => {
    const prmMcpRes = getProtectedResourceMcp(
      new Request(`${ORIGIN}/.well-known/oauth-protected-resource/api/mcp`, {
        headers: { host: 'site.example.com', 'x-forwarded-proto': 'https' },
      }),
    )
    expect(prmMcpRes.status).toBe(200)
    const prmMcp = OAuthProtectedResourceMetadataSchema.parse(await prmMcpRes.json())
    expect(prmMcp.resource).toBe(MCP_URL)
    expect(prmMcp.authorization_servers).toEqual([ORIGIN])
    expect(prmMcp.scopes_supported).toEqual(['mcp:edit', 'mcp:read'])

    const prmRootRes = getProtectedResourceRoot(
      new Request(`${ORIGIN}/.well-known/oauth-protected-resource`, {
        headers: { host: 'site.example.com', 'x-forwarded-proto': 'https' },
      }),
    )
    expect(prmRootRes.status).toBe(200)
    expect(await prmRootRes.json()).toEqual(prmMcp)

    const asRes = getAuthServerMetadata(
      new Request(`${ORIGIN}/.well-known/oauth-authorization-server`, {
        headers: { host: 'site.example.com', 'x-forwarded-proto': 'https' },
      }),
    )
    expect(asRes.status).toBe(200)
    const asMeta = OAuthMetadataSchema.parse(await asRes.json())
    expect(asMeta.issuer).toBe(ORIGIN)
    expect(asMeta.authorization_endpoint).toBe(`${ORIGIN}/oauth/authorize`)
    expect(asMeta.token_endpoint).toBe(`${ORIGIN}/api/oauth/token`)
    expect(asMeta.registration_endpoint).toBe(`${ORIGIN}/api/oauth/register`)
    expect(asMeta.revocation_endpoint).toBe(`${ORIGIN}/api/oauth/revoke`)
    expect(asMeta.code_challenge_methods_supported).toEqual(['S256'])
  })

  it('advertises resource_metadata on 401 and supports CORS preflight on /api/mcp', async () => {
    const preflight = mcpOptions()
    expect(preflight.status).toBe(204)
    expect(preflight.headers.get('access-control-expose-headers')).toContain('WWW-Authenticate')

    const res = await callMcp('initialize', undefined, {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1.0' },
    })
    expect(res.status).toBe(401)
    const wwwAuth = res.headers.get('www-authenticate') ?? ''
    expect(wwwAuth).toContain('Bearer')
    expect(wwwAuth).toContain(
      `resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/api/mcp"`,
    )
  })

  it('validates redirect URIs for RFC 8252 native and HTTPS clients', () => {
    expect(isValidOAuthRedirectUri('https://claude.ai/api/mcp/auth_callback')).toBe(true)
    expect(isValidOAuthRedirectUri('http://127.0.0.1:4321/callback')).toBe(true)
    expect(isValidOAuthRedirectUri('http://localhost:8080/oauth/callback')).toBe(true)
    expect(isValidOAuthRedirectUri('cursor://anysphere.cursor-retrieval/oauth/callback')).toBe(true)
    expect(isValidOAuthRedirectUri('vscode://vscode.github-authentication/did-authenticate')).toBe(
      true,
    )

    expect(isValidOAuthRedirectUri('http://example.com/callback')).toBe(false)
    expect(isValidOAuthRedirectUri('javascript:alert(1)')).toBe(false)
    expect(isValidOAuthRedirectUri('https://claude.ai/cb#fragment')).toBe(false)
  })

  it('completes DCR -> PKCE S256 token exchange -> MCP tool listing -> code replay revocation', async () => {
    const redirectUri = 'http://127.0.0.1:54321/callback'
    const regRes = await registerClientRoute(
      new Request(`${ORIGIN}/api/oauth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Claude Code Test',
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: 'none',
        }),
      }),
    )
    expect(regRes.status).toBe(201)
    const client = (await regRes.json()) as { client_id: string; client_name: string }
    expect(client.client_id).toMatch(/^chai_cid_/)
    expect(client.client_name).toBe('Claude Code Test')

    const { verifier, challenge } = makePkcePair()
    const { code } = await createAuthorizationCode(
      {
        clientId: client.client_id,
        userId,
        redirectUri,
        codeChallenge: challenge,
        scope: 'mcp:edit',
        resource: MCP_URL,
      },
      { appId },
    )

    // Wrong PKCE verifier must fail without issuing tokens.
    const badPkceRes = await postForm(tokenRoute, `${ORIGIN}/api/oauth/token`, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code,
      redirect_uri: redirectUri,
      code_verifier: 'wrong-verifier-that-is-at-least-43-characters-long-12345',
      resource: MCP_URL,
    })
    expect(badPkceRes.status).toBe(400)
    expect((await badPkceRes.json()).error).toBe('invalid_grant')

    // Mint a fresh code for the happy path (the failed attempt consumed the prior code).
    const { code: goodCode } = await createAuthorizationCode(
      {
        clientId: client.client_id,
        userId,
        redirectUri,
        codeChallenge: challenge,
        scope: 'mcp:edit',
        resource: MCP_URL,
      },
      { appId },
    )

    const tokenRes = await postForm(tokenRoute, `${ORIGIN}/api/oauth/token`, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code: goodCode,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      resource: MCP_URL,
    })
    expect(tokenRes.status).toBe(200)
    const tokens = (await tokenRes.json()) as {
      access_token: string
      refresh_token: string
      token_type: string
      expires_in: number
      scope: string
    }
    expect(tokens.token_type).toBe('Bearer')
    expect(tokens.access_token.startsWith(OAUTH_ACCESS_TOKEN_PREFIX)).toBe(true)
    expect(tokens.refresh_token.startsWith(OAUTH_REFRESH_TOKEN_PREFIX)).toBe(true)
    expect(tokens.scope).toBe('mcp:edit')

    // Use the OAuth access token to call `/api/mcp` (`tools/list`).
    const toolsRes = await callMcp('tools/list', tokens.access_token)
    expect(toolsRes.status).toBe(200)
    const toolsPayload = (await toolsRes.json()) as {
      result: { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> }
    }
    const toolNames = toolsPayload.result.tools.map((t) => t.name)
    expect(toolNames.length).toBeGreaterThan(0)
    // Edit scope exposes write tools for an admin user.
    expect(toolsPayload.result.tools.some((t) => t.annotations?.readOnlyHint === false)).toBe(true)

    // Replaying the consumed authorization code must fail AND revoke the minted access token.
    const replayRes = await postForm(tokenRoute, `${ORIGIN}/api/oauth/token`, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code: goodCode,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    })
    expect(replayRes.status).toBe(400)

    const revokedMcpRes = await callMcp('tools/list', tokens.access_token)
    expect(revokedMcpRes.status).toBe(401)
  })

  it('clamps mcp:read tokens to read-only tools even for site admins', async () => {
    const redirectUri = 'https://reader.example.com/callback'
    const regRes = await registerClientRoute(
      new Request(`${ORIGIN}/api/oauth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Read-only Inspector',
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: 'none',
        }),
      }),
    )
    const client = (await regRes.json()) as { client_id: string }
    const { verifier, challenge } = makePkcePair()
    const { code } = await createAuthorizationCode(
      {
        clientId: client.client_id,
        userId,
        redirectUri,
        codeChallenge: challenge,
        scope: 'mcp:read',
        resource: MCP_URL,
      },
      { appId },
    )

    const tokenRes = await postForm(tokenRoute, `${ORIGIN}/api/oauth/token`, {
      grant_type: 'authorization_code',
      client_id: client.client_id,
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
      resource: MCP_URL,
    })
    const tokens = (await tokenRes.json()) as { access_token: string; scope: string }
    expect(tokens.scope).toBe('mcp:read')

    const toolsRes = await callMcp('tools/list', tokens.access_token)
    expect(toolsRes.status).toBe(200)
    const toolsPayload = (await toolsRes.json()) as {
      result: { tools: Array<{ name: string; annotations?: { readOnlyHint?: boolean } }> }
    }
    expect(toolsPayload.result.tools.length).toBeGreaterThan(0)
    // Every visible tool must be read-only.
    expect(toolsPayload.result.tools.every((t) => t.annotations?.readOnlyHint === true)).toBe(true)
  })

  it('rotates refresh tokens, detects replay, and supports RFC 7009 revocation', async () => {
    const redirectUri = 'https://confidential.example.com/cb'
    const regRes = await registerClientRoute(
      new Request(`${ORIGIN}/api/oauth/register`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          client_name: 'Hosted Client',
          redirect_uris: [redirectUri],
          token_endpoint_auth_method: 'client_secret_basic',
        }),
      }),
    )
    expect(regRes.status).toBe(201)
    const client = (await regRes.json()) as { client_id: string; client_secret: string }
    expect(client.client_secret).toMatch(/^chai_cs_/)

    const basicHeader = `Basic ${Buffer.from(`${client.client_id}:${client.client_secret}`).toString('base64')}`
    const { verifier, challenge } = makePkcePair()
    const { code } = await createAuthorizationCode(
      {
        clientId: client.client_id,
        userId,
        redirectUri,
        codeChallenge: challenge,
        scope: 'mcp:edit',
        resource: MCP_URL,
      },
      { appId },
    )

    const firstTokenRes = await postForm(
      tokenRoute,
      `${ORIGIN}/api/oauth/token`,
      {
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      },
      { authorization: basicHeader },
    )
    expect(firstTokenRes.status).toBe(200)
    const first = (await firstTokenRes.json()) as {
      access_token: string
      refresh_token: string
    }

    // Rotate and downscope from mcp:edit -> mcp:read.
    const refreshRes = await postForm(
      tokenRoute,
      `${ORIGIN}/api/oauth/token`,
      {
        grant_type: 'refresh_token',
        refresh_token: first.refresh_token,
        scope: 'mcp:read',
      },
      { authorization: basicHeader },
    )
    expect(refreshRes.status).toBe(200)
    const rotated = (await refreshRes.json()) as {
      access_token: string
      refresh_token: string
      scope: string
    }
    expect(rotated.scope).toBe('mcp:read')
    expect(rotated.refresh_token).not.toBe(first.refresh_token)

    // Cannot widen back from mcp:read -> mcp:edit.
    const widenRes = await postForm(
      tokenRoute,
      `${ORIGIN}/api/oauth/token`,
      {
        grant_type: 'refresh_token',
        refresh_token: rotated.refresh_token,
        scope: 'mcp:edit',
      },
      { authorization: basicHeader },
    )
    expect(widenRes.status).toBe(400)
    expect((await widenRes.json()).error).toBe('invalid_scope')

    // Replaying the old refresh token revokes the entire session family.
    const replayRefreshRes = await postForm(
      tokenRoute,
      `${ORIGIN}/api/oauth/token`,
      {
        grant_type: 'refresh_token',
        refresh_token: first.refresh_token,
      },
      { authorization: basicHeader },
    )
    expect(replayRefreshRes.status).toBe(400)

    const afterReplay = await callMcp('tools/list', rotated.access_token)
    expect(afterReplay.status).toBe(401)

    // Fresh token + explicit RFC 7009 revocation.
    const { code: code2 } = await createAuthorizationCode(
      {
        clientId: client.client_id,
        userId,
        redirectUri,
        codeChallenge: challenge,
        scope: 'mcp:edit',
        resource: MCP_URL,
      },
      { appId },
    )
    const secondRes = await postForm(
      tokenRoute,
      `${ORIGIN}/api/oauth/token`,
      {
        grant_type: 'authorization_code',
        code: code2,
        redirect_uri: redirectUri,
        code_verifier: verifier,
      },
      { authorization: basicHeader },
    )
    const second = (await secondRes.json()) as { access_token: string }
    expect((await callMcp('tools/list', second.access_token)).status).toBe(200)

    const revokeRes = await postForm(
      revokeRoute,
      `${ORIGIN}/api/oauth/revoke`,
      { token: second.access_token },
      { authorization: basicHeader },
    )
    expect(revokeRes.status).toBe(200)
    expect((await callMcp('tools/list', second.access_token)).status).toBe(401)
  })

  it('preserves existing Payload API key authentication on /api/mcp', async () => {
    const res = await callMcp('tools/list', userApiKey)
    expect(res.status).toBe(200)
    const data = (await res.json()) as { result: { tools: unknown[] } }
    expect(data.result.tools.length).toBeGreaterThan(0)
  })

  it('sets clickjacking protection on /oauth/authorize without CSP form-action', async () => {
    const { NextRequest } = await import('next/server')
    const { proxy } = await import('@/proxy')

    const res = proxy(new NextRequest(`${ORIGIN}/oauth/authorize?client_id=test`))
    expect(res.headers.get('x-frame-options')).toBe('DENY')
    expect(res.headers.get('referrer-policy')).toBe('no-referrer')
    expect(res.headers.get('cache-control')).toBe('no-store')
    const csp = res.headers.get('content-security-policy') ?? ''
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('form-action')
  })
})
