/**
 * ChaiBuilder configuration — plain data, deliberately free of framework imports
 * (`next/headers` and friends) so scripts, CI, and the Payload CLI can import it.
 * Per-request concerns — auth, tenancy, draft, site URL — live in `chaibuilder.server.ts`.
 */
import { Blog } from '@/collections/Blog'
import config from '@payload-config'
import { createNodePgDB } from 'chaipro/db/node-pg'
import {
  asChaiBuilderGlobalProvider,
  buildChaiBuilderConfig,
  payloadMediaPlugin,
} from 'chaipro/payload'
import { aiPlugin } from 'chaipro/plugins/ai-pro/server'
import { animationPlugin } from 'chaipro/plugins/animation/server'
import { mcpPlugin } from 'chaipro/plugins/mcp/server'
import { redirectsPlugin } from 'chaipro/plugins/redirects/server'
import { revisionsPlugin } from 'chaipro/plugins/revisions/server'
import { trashPlugin } from 'chaipro/plugins/trash/server'
import type { ResolvedChaiBuilderServerConfig } from 'chaipro/types'

const chaiConfig: Readonly<ResolvedChaiBuilderServerConfig> = buildChaiBuilderConfig({
  payloadConfig: config,
  db: createNodePgDB({
    // Falls back to a placeholder so a deployment with no environment variables
    // still boots and can serve `/setup`. See `src/payload.config.ts`.
    url: process.env.DATABASE_URL || 'postgres://chai:chai@127.0.0.1:5432/chai-placeholder',
  }),
  features: {
    siteLayout: true,
    ai: false,
  },
  plugins: [
    // Payload-backed DAM (asset actions + media trash entity). Non-Payload
    // hosts would register mediaPlugin({ storage }) instead.
    payloadMediaPlugin(),
    redirectsPlugin(),
    trashPlugin(),
    aiPlugin({ designSystem: true }),
    revisionsPlugin({ drafts: true, maxRevisions: 10 }),
    animationPlugin(),
    // The tools served by the MCP endpoint at `/api/mcp`. Without this plugin the route
    // still authenticates but lists no tools. Preview links go through this app's own
    // draft-mode route rather than the plugin's default `/chai/preview`.
    // `designSystem` registers the design-system tools (read/save a site's design
    // system, design checks, theme/token editing); a site is unaffected until its
    // design system is set up and enabled. Block writes get warning-level checks.
    mcpPlugin({
      previewUrl: ({ baseUrl, slug }) =>
        `${baseUrl}/next/preview?path=${encodeURIComponent(slug)}`,
      designSystem: true,
    }),
  ],
  globalDataProvider: asChaiBuilderGlobalProvider({ slug: 'site-config' }),
  pageTypes: [
    {
      collection: Blog,
      helpText: 'A blog post page',
      dynamicSegments: '/[a-zA-Z0-9-]+',
      dataProviderDepth: 2,
    }
  ],
  collections: [Blog],
})

export default chaiConfig
