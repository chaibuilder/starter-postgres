import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { OAUTH_ACCESS_TOKEN_PREFIX } from './constants'

/** Cryptographically random URL-safe token with an optional identifying prefix. */
export function generateOAuthToken(prefix = '', byteLength = 32): string {
  return `${prefix}${randomBytes(byteLength).toString('base64url')}`
}

/** SHA-256 hex digest used to store and look up secrets without keeping plaintext in Postgres. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

/** Compute the RFC 7636 PKCE S256 challenge (`BASE64URL(SHA256(verifier))`). */
export function computePkceS256Challenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url')
}

/** Constant-time UTF-8 string comparison. */
export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return timingSafeEqual(bufA, bufB)
}

/**
 * RFC 7636 §4.1 verifier format: 43–128 characters from `[A-Za-z0-9\-._~]`.
 * Verifies the verifier matches the stored S256 challenge in constant time.
 */
const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/

export function verifyPkceS256(verifier: string, expectedChallenge: string): boolean {
  if (!PKCE_VERIFIER_RE.test(verifier)) return false
  const computed = computePkceS256Challenge(verifier)
  return constantTimeEqual(computed, expectedChallenge)
}

/**
 * Extract an OAuth access token issued by this site from an `Authorization: Bearer ...` header.
 * Returns `null` for Payload API keys, Payload JWTs, or missing headers so existing API-key
 * authentication continues untouched.
 */
export function extractOAuthAccessToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) return null
  const trimmed = authorizationHeader.trim()
  const match = /^Bearer\s+(\S+)$/i.exec(trimmed)
  if (!match) return null
  const token = match[1]
  if (!token.startsWith(OAUTH_ACCESS_TOKEN_PREFIX)) return null
  return token
}
