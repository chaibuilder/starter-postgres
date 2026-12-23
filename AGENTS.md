# Agents

This project uses the Payload CMS skill at `.agents/skills/payload/`.
Start with `.agents/skills/payload/SKILL.md` for a quick reference, then see `.agents/skills/payload/reference/` for detailed docs.

This project is a collaboration of Payload CMS and ChaiBuilder.
Start with `.agents/skills/chaibuilder/SKILL.md` for ChaiBuilder tasks, then read only the matching guide in `.agents/skills/chaibuilder/references/`.

Naming:
- Always use CHAIBUILDER or ChaiBuilder. never use with spaces or underscore to separate two words.

## Project Skills

Use `.agents/skills/chaibuilder/SKILL.md` as the entry point for ChaiBuilder tasks. Read only the matching reference guide below:

| Task | Path | Use when |
| --- | --- | --- |
| `connect-mcp` | `.agents/skills/chaibuilder/references/connect-mcp.md` | Connect Claude Code, Cursor, Claude Desktop, VS Code, Codex, or Antigravity to `/api/mcp` with a Payload API key. |
| `create-custom-block` | `.agents/skills/chaibuilder/references/create-custom-block.md` | Create and register a custom React Server Component ChaiBuilder block (with optional client island and data provider). |
| `deploy-vercel` | `.agents/skills/chaibuilder/references/deploy-vercel.md` | Deploy a ChaiBuilder project to Vercel in one production deploy with remote PostgreSQL migrations and seeding. |
| `deploy-cloudflare` | `.agents/skills/chaibuilder/references/deploy-cloudflare.md` | Adapt and deploy a ChaiBuilder project to Cloudflare Workers using `vinext`, `@cloudflare/vite-plugin`, and the `cf` CLI. |
| `toggle-builder-flags` | `.agents/skills/chaibuilder/references/toggle-builder-flags.md` | Toggle ChaiBuilder core `features` flags, server/client feature plugins, and experimental browser flags. |
| `add-multilingual` | `.agents/skills/chaibuilder/references/add-multilingual.md` | Enable multilingual locales across Payload, `multilingualPlugin`, `apps`/`apps_online`, and frontend routes. |
| `configure-storage-bucket` | `.agents/skills/chaibuilder/references/configure-storage-bucket.md` | Configure Cloudflare R2, Amazon S3, Supabase Storage, or custom S3-compatible object storage for Media uploads. |
| `upgrade-chaipro` | `.agents/skills/chaibuilder/references/upgrade-chaipro.md` | Upgrade `chaipro`, update `pnpm-workspace.yaml`, check peer and PostgreSQL schema diffs, regenerate artifacts, and verify build/tests. |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
