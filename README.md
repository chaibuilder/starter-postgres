# ChaiBuilder Starter

A website builder you host yourself, built with Next.js and Payload CMS.

## Deploy your site

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fchaibuilder%2Fchaibuilder-starter&project-name=my-chai-site&repository-name=my-chai-site)

Configure your PostgreSQL database, apply migrations (`pnpm payload migrate`), seed your admin user and site record, and set the required environment variables below in your hosting provider before deploying.

> **Tip:** For Vercel or Cloudflare Workers, use the [`deploy-vercel`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-vercel.md) or [`deploy-cloudflare`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-cloudflare.md) guide. See [Using AI prompts and skills](#using-ai-prompts-and-skills).

## Environment variables

See [`.env.example`](./.env.example) for the full list with comments.

| Variable | Required | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Where content is stored. A PostgreSQL connection string, e.g. `postgres://user:password@host:5432/db?sslmode=require`. |
| `PAYLOAD_SECRET` | Yes | Signs login sessions. Generate with `openssl rand -hex 32`. |
| `CHAIBUILDER_APP_KEY` | Yes | Identifies your site in the database. |
| `NEXT_PUBLIC_SERVER_URL` | Recommended | Your site's public address, used in sitemaps and share links. |
| `BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Recommended | Object storage for uploads. **Without these, uploaded images are lost on every deploy.** `S3_ENDPOINT` is also needed for Cloudflare R2. |
| `AI_GATEWAY_API_KEY` | Optional | Enables AI-assisted editing through the Vercel AI Gateway. |
| `OPENROUTER_API_KEY` | Optional | Enables AI-assisted editing through [OpenRouter](https://openrouter.ai). Use this *or* `AI_GATEWAY_API_KEY`. |
| `PAYLOAD_ADMIN_ROUTE` | Optional | Serves the admin panel from a custom path. |

## Local development

The quickest way to start a new project locally is the CLI, which migrates the database, seeds your account and site, and writes a `.env` for you:

```bash
npx chaibuilder-app create
```

To run this repository directly:

```bash
cp .env.example .env      # fill in DATABASE_URL, PAYLOAD_SECRET, and CHAIBUILDER_APP_KEY
pnpm install
pnpm payload migrate
pnpm dev
```

Requires Node.js ^22.22.2 || ^24.15.0 || >=26 (24 LTS recommended), pnpm 9+, and a PostgreSQL server. `docker compose up -d
postgres` starts one that matches the default `DATABASE_URL` above.

> **Tip:** For Vercel or Cloudflare Workers, use the [`deploy-vercel`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-vercel.md) or [`deploy-cloudflare`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-cloudflare.md) guide. See [Using AI prompts and skills](#using-ai-prompts-and-skills).

## Using AI prompts and skills

This starter includes two top-level agent skills in [`.agents/skills/`](./.agents/skills) and an index in [`AGENTS.md`](./AGENTS.md):

- [`chaibuilder`](./.agents/skills/chaibuilder/SKILL.md): Router skill for ChaiBuilder tasks, with detailed guides installed via `@chaibuilder/skills` (`node_modules/@chaibuilder/skills/skills/chaibuilder/references/`).
- [`payload`](./.agents/skills/payload/SKILL.md): Router skill for Payload CMS tasks, with detailed docs in `reference/`.

Use an AI coding agent with these skills as the standard way to deploy, configure, extend, and upgrade this project.

Each guide gives the agent exact file paths, safe defaults, migration checks, and verification steps.
This workflow prevents missed configuration steps and avoids manual errors.

### How to use prompts and skills

1. Open this repository in your AI coding agent (Claude Code, Cursor, Codex, VS Code, or Antigravity).
2. Send a short prompt that states your goal and target choices.
3. Let the agent load `.agents/skills/chaibuilder/SKILL.md` and read only the matching guide in `node_modules/@chaibuilder/skills/skills/chaibuilder/references/`.
4. Answer the confirmation questions from the agent before the agent changes files or deploys resources.
5. Keep real secrets out of committed files and place credentials in `.env` or your host dashboard.

If your AI tool does not load `.agents/skills/` automatically, include the skill and reference paths in your prompt:

```text
Follow .agents/skills/chaibuilder/SKILL.md and node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-vercel.md to deploy this ChaiBuilder project to Vercel.
```

### Included skills and example prompts

| Task | Guide | Example prompt |
| --- | --- | --- |
| Deploy to Vercel with PostgreSQL | [`deploy-vercel`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-vercel.md) | `Deploy this ChaiBuilder project to Vercel.` |
| Deploy to Cloudflare Workers | [`deploy-cloudflare`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/deploy-cloudflare.md) | `Deploy this ChaiBuilder project to Cloudflare Workers.` |
| Set up R2 or S3 media uploads | [`configure-storage-bucket`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/configure-storage-bucket.md) | `Configure Cloudflare R2 for media uploads.` |
| Connect an AI client to `/api/mcp` | [`connect-mcp`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/connect-mcp.md) | `Connect Cursor to this site MCP server.` |
| Create a custom ChaiBuilder block | [`create-custom-block`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/create-custom-block.md) | `Create a custom PricingTable block with heading and tiers.` |
| Enable multilingual locales | [`add-multilingual`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/add-multilingual.md) | `Add French and Spanish localization to this site.` |
| Toggle editor flags and plugins | [`toggle-builder-flags`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/toggle-builder-flags.md) | `Enable dark mode and disable design tokens in the editor.` |
| Upgrade `chaipro` safely | [`upgrade-chaipro`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/upgrade-chaipro.md) | `Upgrade chaipro to the latest version and check migrations.` |
| Build Payload CMS collections and hooks | [`payload`](./.agents/skills/payload/SKILL.md) | `Add a Testimonials collection in Payload CMS with public read access.` |

### Project skills vs. MCP

Use **project skills** (`.agents/skills/`) in an AI coding agent to change code, configuration, deployments, and packages.
Use the **MCP endpoint** (`/api/mcp`) in an AI client to edit pages and CMS content on a running site.
See [AI agents (MCP)](#ai-agents-mcp) for MCP setup details.

### Running the tests

Tests need a Postgres server too. They create and wipe their own databases
(`chai_test`, plus `chai_test_e2e` and `chai_test_seed`), so they never touch
the one in `DATABASE_URL`:

```bash
pnpm test        # integration, then end-to-end
pnpm test:int    # integration only
pnpm test:e2e    # end-to-end only
```

By default they connect to `127.0.0.1:5432` as your OS user, which is how
Homebrew and Postgres.app set up a local server. Set `TEST_DATABASE_URL` (in
`.env` is fine) to use a different server or role, for example
`postgres://postgres:postgres@127.0.0.1:5432/chai_test` for the Docker Compose
database.

End-to-end tests start their own server on port 3100, so a dev server already
running on port 3000 is not affected. The first run needs a browser:
`pnpm exec playwright install chromium`.

## PostgreSQL

Any PostgreSQL 13+ server works — Neon, Supabase, Vercel Postgres, Amazon RDS, or
your own. Two things are worth knowing:

- **TLS.** Hosted providers require it and hand you a URL ending in
  `?sslmode=require`. Keep that suffix. If your server uses a private
  certificate authority, use `?sslmode=no-verify`.
- **PostGIS.** Site Config stores a map location as a geographic point, which
  Postgres only understands once the PostGIS extension exists. Providers offer it
  as a toggle in their dashboard; on your own server, run `CREATE EXTENSION
  postgis;` in the database once.

## Media storage

Hosts like Vercel and Netlify do not keep files that your site writes to disk, so
uploads must go to object storage. Cloudflare R2 and Amazon S3 both work:

1. Create a bucket.
2. Create an API token for it with read and write access.
3. Add `BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (plus
   `S3_ENDPOINT` for R2) to your environment variables and redeploy.

> **Tip:** To configure R2, S3, or Supabase Storage with an AI agent, use the [`configure-storage-bucket`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/configure-storage-bucket.md) guide.

## Database migrations

Database tables are created from the migrations in `src/migrations`.

They are deliberately **not** applied automatically on every production start:
against a database whose tables came from `PAYLOAD_DB_PUSH`, Payload asks an
interactive "data loss will occur" question that a build or a serverless boot
cannot answer. Apply migrations explicitly with:

```bash
pnpm payload migrate           # apply pending migrations
pnpm payload migrate:create    # create one after changing a collection
```

## Useful commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start the development server |
| `pnpm build` | Build for production |
| `pnpm start` | Run the production build |
| `pnpm test:int` | Run integration tests |
| `pnpm test:e2e` | Run end-to-end tests |

## AI agents (MCP)

This site exposes a [Model Context Protocol](https://modelcontextprotocol.io) endpoint at
`/api/mcp`, so an MCP-capable client (Claude, Cursor, VS Code, ChatGPT, …) can edit your content
with plain-language commands.

### Connect with OAuth (recommended)

OAuth 2.1 (RFC 9728 discovery, RFC 7591 Dynamic Client Registration, PKCE S256, and rotating
refresh tokens) is ready out of the box once your database is migrated and environment variables are set:

1. Add `<your-site>/api/mcp` as a remote MCP server in your AI client (Claude.ai, Claude Desktop,
   Claude Code, Cursor, VS Code, etc.).
2. Your client opens `<your-site>/oauth/authorize` in the browser.
3. Sign in with your ChaiBuilder account, choose **Edit site content** or **Read-only access**, and
   click **Authorize**.

### Connect with a Payload API key (headless / scripts)

You can also authenticate directly with a per-user API key: open your user in the admin panel, tick
**Enable API Key**, and send `Authorization: Bearer <your-api-key>` to `<your-site>/api/mcp`.

In both modes, an agent acts strictly within the authorizing user's `app_users` permissions —
browser cookies are never used on `/api/mcp`, edits land as drafts until published, and every
change is versioned and reversible. A site created before an upgrade should run
`pnpm payload migrate` so the `mcp_oauth_*` and API-key tables/columns exist. Refused requests are
logged on the server with the reason, prefixed `[mcp] Refused`. See
[chaibuilder.com/docs/ai/mcp-setup](https://www.chaibuilder.com/docs/ai/mcp-setup) for more details.

> **Tip:** To configure an AI client and verify `/api/mcp` automatically, use the [`connect-mcp`](./node_modules/@chaibuilder/skills/skills/chaibuilder/references/connect-mcp.md) guide.

## Documentation

Full documentation is at [chaibuilder.com/docs](https://www.chaibuilder.com/docs).
# my-new-site
