/**
 * OAuth scopes offered by this ChaiBuilder MCP server.
 *
 * Scopes act as a delegation ceiling on top of the authorizing user's `app_users`
 * permissions (`effective = userPermissions ∩ delegatedPermissions`):
 * - `mcp:edit` delegates the user's full site-editing permissions (drafts, pages,
 *   blocks, theme, assets, redirects, and publishing when confirmed).
 * - `mcp:read` clamps the token to read-only inspection even if the user is an admin.
 */
export const OAUTH_SCOPES = ['mcp:edit', 'mcp:read'] as const
export type OAuthScope = (typeof OAUTH_SCOPES)[number]

export const DEFAULT_OAUTH_SCOPE: OAuthScope = 'mcp:edit'

const SUPPORTED_SCOPE_SET: ReadonlySet<string> = new Set(OAUTH_SCOPES)

/**
 * Read-only permission ceiling applied when a token carries only `mcp:read`.
 * Includes `mcp:use` plus every read permission across pages, partials, assets,
 * library, design tokens, domains, and CMS content collections.
 */
export const MCP_READ_ONLY_DELEGATED_PERMISSIONS: readonly string[] = [
  'mcp:use',
  'app:read',
  'pages:read',
  'partials:read',
  'assets:read',
  'library:read',
  'ai:read',
  'design_tokens:read',
  'domains:read',
  'blog:read',
  'legal:read',
]

export const OAUTH_SCOPE_INFO: Record<
  OAuthScope,
  { label: string; summary: string; capabilities: string[] }
> = {
  'mcp:edit': {
    label: 'Edit site content',
    summary: 'Read and edit pages, blocks, theme, design system, media, and redirects.',
    capabilities: [
      'Read pages, blocks, site settings, theme, and assets',
      'Create and update draft pages, blocks, styles, and uploads',
      'Publish changes only when you explicitly confirm',
    ],
  },
  'mcp:read': {
    label: 'Read-only access',
    summary: 'Inspect pages, blocks, site settings, design system, and media without editing.',
    capabilities: [
      'List and inspect pages, blocks, and site structure',
      'Read theme, design tokens, and media metadata',
      'Cannot modify drafts, upload files, or publish changes',
    ],
  },
}

/**
 * Normalize a client-requested scope string into our canonical granted scope.
 *
 * - If the client explicitly requests only `mcp:read`, never widen it to `mcp:edit`.
 * - If `mcp:edit` is requested (alone or alongside `mcp:read`), resolve to `mcp:edit`.
 * - If scope is omitted or contains only unrecognized vendor scopes, default to `mcp:edit`
 *   (RFC 6749 §3.3 allows the authorization server to apply a default scope and report it
 *   in the token response).
 */
export function resolveRequestedScope(rawScope?: string | null): OAuthScope {
  if (!rawScope || !rawScope.trim()) {
    return DEFAULT_OAUTH_SCOPE
  }
  const requested = rawScope
    .trim()
    .split(/\s+/)
    .filter((token) => SUPPORTED_SCOPE_SET.has(token))

  if (requested.includes('mcp:edit')) return 'mcp:edit'
  if (requested.includes('mcp:read')) return 'mcp:read'
  return DEFAULT_OAUTH_SCOPE
}

/**
 * Validate a requested refresh-token downscope (RFC 6749 §6):
 * a refreshed token may keep the granted scope or narrow `mcp:edit` -> `mcp:read`,
 * but may never widen `mcp:read` -> `mcp:edit`.
 */
export function resolveRefreshedScope(
  grantedScope: string,
  requestedScope?: string | null,
): { ok: true; scope: OAuthScope } | { ok: false } {
  const granted = resolveRequestedScope(grantedScope)
  if (!requestedScope || !requestedScope.trim()) {
    return { ok: true, scope: granted }
  }

  const tokens = requestedScope.trim().split(/\s+/).filter(Boolean)
  const recognized = tokens.filter((t) => SUPPORTED_SCOPE_SET.has(t))
  if (recognized.length === 0) {
    return { ok: false }
  }

  if (granted === 'mcp:read' && recognized.includes('mcp:edit')) {
    return { ok: false }
  }

  return { ok: true, scope: recognized.includes('mcp:edit') ? 'mcp:edit' : 'mcp:read' }
}

/**
 * Convert an OAuth scope string into ChaiBuilder's `delegatedPermissions` ceiling.
 * `null` leaves the user's `app_users` permissions unclamped; a permission array clamps
 * `effective = userPermissions ∩ delegatedPermissions`.
 */
export function delegatedPermissionsForScope(scope: string): string[] | null {
  const resolved = resolveRequestedScope(scope)
  if (resolved === 'mcp:read') {
    return [...MCP_READ_ONLY_DELEGATED_PERMISSIONS]
  }
  return null
}

/** Whether a user's resolved ChaiBuilder permission list includes any write capability. */
export function userCanEditSite(permissions: string[] | null | undefined): boolean {
  if (!permissions || permissions.length === 0) return false
  return permissions.some(
    (p) =>
      p === '*' ||
      p === 'pages:*' ||
      p === 'pages:update' ||
      p === 'pages:create' ||
      p === 'theme:edit',
  )
}
