# ChaiBuilder Starter

A self-hosted visual website builder for Next.js and Payload CMS, backed by PostgreSQL.

<!-- TODO: Replace YOUR_VIDEO_ID with your YouTube video ID -->
[![Watch ChaiBuilder walkthrough on YouTube](https://img.youtube.com/vi/YOUR_VIDEO_ID/maxresdefault.jpg)](https://www.youtube.com/watch?v=YOUR_VIDEO_ID)

This starter is designed to be set up, customized, upgraded, and deployed through **AI prompts and agent skills** instead of manual setup steps.

> ## 🤖 Built-in MCP support
> Every site ships with a [Model Context Protocol](https://modelcontextprotocol.io) server at **`/api/mcp`** with OAuth 2.1 sign-in. Connect Claude, Cursor, VS Code, ChatGPT, or any MCP-capable client and edit pages, design systems, and content in plain language. Edits land as drafts, and every change is versioned and reversible. [Jump to MCP setup](#connecting-an-ai-client-to-apimcp).

## Quick start

Open your AI coding agent (Claude Code, Cursor, Codex, Antigravity, or VS Code) and run:

```text
Create a ChaiBuilder NextJS project: chaibuilder.com/SKILL.md
```

Your agent reads [`chaibuilder.com/SKILL.md`](https://chaibuilder.com/SKILL.md) and guides you through scaffolding the project, configuring PostgreSQL, creating your admin account, and getting the app running locally.

> **Prerequisites:** Node.js `^22.22.2 || ^24.15.0 || >=26` (24 LTS recommended), pnpm 9+, and PostgreSQL 13+ with PostGIS enabled.

## Skills

All ChaiBuilder workflows live in [`@chaibuilder/skills`](https://github.com/chaibuilder/skills) ([npm](https://www.npmjs.com/package/@chaibuilder/skills)) and are pre-wired into this repository through [`.agents/skills/`](./.agents/skills) and [`AGENTS.md`](./AGENTS.md):

- **[`chaibuilder`](./.agents/skills/chaibuilder/SKILL.md)** — Router skill backed by [`@chaibuilder/skills`](https://github.com/chaibuilder/skills) for deployments, storage, MCP setup, custom blocks, localization, editor flags, and `chaipro` upgrades.
- **[`payload`](./.agents/skills/payload/SKILL.md)** — Skill for Payload CMS collections, fields, hooks, access control, and queries.

### How to use prompts and skills

1. Open this repository in your AI coding agent.
2. Send a short, plain-language prompt stating what you want to do.
3. Let the agent load the matching skill from `@chaibuilder/skills` (or `.agents/skills/payload/`).
4. Confirm any choices or environment variables when prompted — keep real secrets in `.env` or your host dashboard, never in committed files.

If your AI tool does not load `.agents/skills/` automatically, mention the skill entry point in your prompt:

```text
Follow .agents/skills/chaibuilder/SKILL.md to deploy this ChaiBuilder project to Vercel.
```

### Prompts & skills reference

| Task | Skill / guide | Example prompt |
| --- | --- | --- |
| Create a new ChaiBuilder project | [`chaibuilder.com/SKILL.md`](https://chaibuilder.com/SKILL.md) | `Create a ChaiBuilder NextJS project: chaibuilder.com/SKILL.md` |
| Deploy to Vercel with PostgreSQL | [`deploy-vercel`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/deploy-vercel.md) | `Deploy this ChaiBuilder project to Vercel.` |
| Deploy to Cloudflare Workers | [`deploy-cloudflare`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/deploy-cloudflare.md) | `Deploy this ChaiBuilder project to Cloudflare Workers.` |
| Configure R2, S3, or Supabase media uploads | [`configure-storage-bucket`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/configure-storage-bucket.md) | `Configure Cloudflare R2 for media uploads.` |
| Connect an AI client to `/api/mcp` | [`connect-mcp`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/connect-mcp.md) | `Connect Cursor to this site's MCP server.` |
| Create a custom ChaiBuilder block | [`create-custom-block`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/create-custom-block.md) | `Create a custom PricingTable block with heading and tiers.` |
| Enable multilingual locales | [`add-multilingual`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/add-multilingual.md) | `Add French and Spanish localization to this site.` |
| Toggle editor flags and plugins | [`toggle-builder-flags`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/toggle-builder-flags.md) | `Enable dark mode and disable design tokens in the editor.` |
| Upgrade `chaipro` safely | [`upgrade-chaipro`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/upgrade-chaipro.md) | `Upgrade chaipro to the latest version and check migrations.` |
| Build Payload CMS collections and hooks | [`payload`](./.agents/skills/payload/SKILL.md) | `Add a Testimonials collection in Payload CMS with public read access.` |

You can also prompt your agent for routine project tasks like running the local dev server, creating or applying database migrations, or running the integration and end-to-end test suites.

## Skills vs. MCP

- **Project skills (`@chaibuilder/skills`)** are for your **AI coding agent** to modify code, configuration, custom blocks, upgrades, and deployments.
- **MCP (`/api/mcp`)** is for your **AI client** (Claude, Cursor, VS Code, ChatGPT, etc.) to edit pages, design systems, and CMS content on a running site using plain-language prompts.

### Connecting an AI client to `/api/mcp`

This site exposes a [Model Context Protocol](https://modelcontextprotocol.io) endpoint at `/api/mcp` with OAuth 2.1 (RFC 9728 discovery, RFC 7591 Dynamic Client Registration, PKCE S256, and rotating refresh tokens) ready out of the box:

1. Add `<your-site>/api/mcp` as a remote MCP server in your AI client.
2. Your client opens `<your-site>/oauth/authorize` in the browser.
3. Sign in with your ChaiBuilder account, choose **Edit site content** or **Read-only access**, and click **Authorize**.

For headless tools or scripts, you can also enable a per-user Payload API key in the admin panel and authenticate with a Bearer token, or prompt your coding agent using the [`connect-mcp`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/connect-mcp.md) skill to wire it up and verify the connection automatically.

In both modes, agents act strictly within the authorizing user's permissions, edits land as drafts until published, and every change is versioned and reversible. See [chaibuilder.com/docs/ai/mcp-setup](https://www.chaibuilder.com/docs/ai/mcp-setup) for details.

## Configuration notes

### Environment variables

Your agent and skills will guide you through configuring these values in `.env` (locally) or in your hosting provider's dashboard. See [`.env.example`](./.env.example) for the complete list with comments.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string where content is stored. Keep `?sslmode=require` on hosted providers. |
| `PAYLOAD_SECRET` | Yes | Secret key used to sign login sessions. |
| `CHAIBUILDER_APP_KEY` | Yes | Canonical UUID identifying your site in the database (also enables S3/R2 media prefixing). |
| `NEXT_PUBLIC_SERVER_URL` | Recommended | Your site's public URL, used for sitemaps, OAuth, and share links. |
| `BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Recommended | Object storage for uploads. **Without these, uploaded images are lost on every deploy.** `S3_ENDPOINT` is also needed for Cloudflare R2. |
| `AI_GATEWAY_API_KEY` | Optional | Enables AI-assisted editing through the Vercel AI Gateway. |
| `PAYLOAD_ADMIN_ROUTE` | Optional | Serves the admin panel from a custom path instead of `/admin`. |

### PostgreSQL, storage, and migrations

- **PostgreSQL:** Works with any PostgreSQL 13+ database (Neon, Supabase, Vercel Postgres, Amazon RDS, or self-hosted). Hosted databases require TLS (`?sslmode=require`) and the **PostGIS** extension must be enabled for the Site Config location field.
- **Media storage:** Serverless hosts such as Vercel and Cloudflare do not keep local disk uploads across deploys. Use the [`configure-storage-bucket`](https://github.com/chaibuilder/skills/blob/main/skills/chaibuilder/references/configure-storage-bucket.md) prompt to connect Cloudflare R2, Amazon S3, or Supabase Storage.
- **Database migrations:** Schema changes live in `src/migrations` and are applied explicitly rather than auto-pushed in production. The deployment and upgrade skills handle migration checks for you.

## Documentation

- Full documentation: [chaibuilder.com/docs](https://chaibuilder.com/docs)
- Agent skills: [`@chaibuilder/skills`](https://github.com/chaibuilder/skills)
