import { index, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

/**
 * Dynamically registered OAuth 2.1 clients (RFC 7591) scoped to a ChaiBuilder app.
 * Public clients (Claude Code, Cursor, VS Code, mcp-remote) use PKCE without a secret;
 * confidential clients store only the SHA-256 hash of their `client_secret`.
 */
export const mcpOauthClients = pgTable(
  'mcp_oauth_clients',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    app: uuid('app').notNull(),
    clientId: text('client_id').notNull().unique(),
    clientSecretHash: text('client_secret_hash'),
    clientName: text('client_name').notNull(),
    clientUri: text('client_uri'),
    logoUri: text('logo_uri'),
    redirectUris: jsonb('redirect_uris').$type<string[]>().notNull(),
    grantTypes: jsonb('grant_types').$type<string[]>().notNull(),
    responseTypes: jsonb('response_types').$type<string[]>().notNull(),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method').notNull().default('none'),
    scope: text('scope'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('mcp_oauth_clients_app_idx').on(table.app)],
)

/**
 * Short-lived, single-use OAuth 2.1 authorization codes with PKCE S256 challenges.
 * Only the SHA-256 hash of the raw code is persisted.
 */
export const mcpOauthCodes = pgTable(
  'mcp_oauth_codes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    codeHash: text('code_hash').notNull().unique(),
    app: uuid('app').notNull(),
    clientId: text('client_id').notNull(),
    userId: uuid('user_id').notNull(),
    redirectUri: text('redirect_uri').notNull(),
    codeChallenge: text('code_challenge').notNull(),
    codeChallengeMethod: text('code_challenge_method').notNull().default('S256'),
    scope: text('scope').notNull(),
    resource: text('resource'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('mcp_oauth_codes_app_client_idx').on(table.app, table.clientId),
    index('mcp_oauth_codes_expires_idx').on(table.expiresAt),
  ],
)

/**
 * Issued OAuth 2.1 access and refresh tokens for `/api/mcp`.
 * Only SHA-256 hashes of raw tokens are stored. `familyId` links rotated refresh
 * tokens so replay of a previously rotated token revokes the entire session family.
 */
export const mcpOauthTokens = pgTable(
  'mcp_oauth_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    familyId: uuid('family_id').notNull(),
    sourceCodeHash: text('source_code_hash'),
    app: uuid('app').notNull(),
    clientId: text('client_id').notNull(),
    userId: uuid('user_id').notNull(),
    accessTokenHash: text('access_token_hash').notNull().unique(),
    refreshTokenHash: text('refresh_token_hash').unique(),
    scope: text('scope').notNull(),
    resource: text('resource'),
    accessExpiresAt: timestamp('access_expires_at', { withTimezone: true }).notNull(),
    refreshExpiresAt: timestamp('refresh_expires_at', { withTimezone: true }),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('mcp_oauth_tokens_app_user_idx').on(table.app, table.userId),
    index('mcp_oauth_tokens_family_idx').on(table.familyId),
    index('mcp_oauth_tokens_source_code_idx').on(table.sourceCodeHash),
  ],
)

export const mcpOAuthTables = {
  mcpOauthClients,
  mcpOauthCodes,
  mcpOauthTokens,
}

/**
 * Payload Postgres adapter `beforeSchemaInit` hook. Merges the MCP OAuth tables
 * into Payload's Drizzle schema so `payload migrate:create` and `PAYLOAD_DB_PUSH`
 * stay aware of them and never try to drop them.
 */
export function mcpOAuthSchemaHook<
  TSchema extends { tables: Record<string, unknown> },
>({ schema }: { schema: TSchema }): TSchema {
  return {
    ...schema,
    tables: {
      ...schema.tables,
      ...mcpOAuthTables,
    },
  }
}
