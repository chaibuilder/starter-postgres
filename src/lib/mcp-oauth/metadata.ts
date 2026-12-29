import {
  OAUTH_AUTHORIZE_PATH,
  OAUTH_CODE_CHALLENGE_METHODS,
  OAUTH_GRANT_TYPES,
  OAUTH_REGISTER_PATH,
  OAUTH_RESPONSE_TYPES,
  OAUTH_REVOKE_PATH,
  OAUTH_TOKEN_AUTH_METHODS,
  OAUTH_TOKEN_PATH,
} from './constants'
import { getMcpResourceUrl } from './origin'
import { OAUTH_SCOPES } from './scopes'

/**
 * RFC 9728 OAuth 2.0 Protected Resource Metadata for `/api/mcp`.
 * Tells MCP clients which authorization server protects this endpoint and which scopes exist.
 */
export function buildProtectedResourceMetadata(origin: string) {
  const normalizedOrigin = origin.replace(/\/$/, '')
  return {
    resource: getMcpResourceUrl(normalizedOrigin),
    authorization_servers: [normalizedOrigin],
    scopes_supported: [...OAUTH_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'ChaiBuilder MCP',
  }
}

/**
 * RFC 8414 OAuth 2.0 Authorization Server Metadata.
 * Advertises PKCE S256, dynamic client registration (RFC 7591), authorization_code +
 * refresh_token grants, and RFC 7009 token revocation.
 */
export function buildAuthorizationServerMetadata(origin: string) {
  const normalizedOrigin = origin.replace(/\/$/, '')
  return {
    issuer: normalizedOrigin,
    authorization_endpoint: `${normalizedOrigin}${OAUTH_AUTHORIZE_PATH}`,
    token_endpoint: `${normalizedOrigin}${OAUTH_TOKEN_PATH}`,
    registration_endpoint: `${normalizedOrigin}${OAUTH_REGISTER_PATH}`,
    revocation_endpoint: `${normalizedOrigin}${OAUTH_REVOKE_PATH}`,
    scopes_supported: [...OAUTH_SCOPES],
    response_types_supported: [...OAUTH_RESPONSE_TYPES],
    response_modes_supported: ['query'],
    grant_types_supported: [...OAUTH_GRANT_TYPES],
    token_endpoint_auth_methods_supported: [...OAUTH_TOKEN_AUTH_METHODS],
    revocation_endpoint_auth_methods_supported: [...OAUTH_TOKEN_AUTH_METHODS],
    code_challenge_methods_supported: [...OAUTH_CODE_CHALLENGE_METHODS],
    client_id_metadata_document_supported: false,
  }
}
