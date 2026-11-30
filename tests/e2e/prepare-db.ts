/**
 * Builds a fresh database for the end-to-end run: wipe it, apply the migrations,
 * create the admin account and seed a site, the same way `/setup` does. Run by
 * Playwright's web server command (`pnpm payload run tests/e2e/prepare-db.ts`)
 * before the app starts, so the server boots against a ready database.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { getPayload, type Migration } from 'payload'
import { createAppRecord } from '@/app/(setup)/lib/create-app-record'
import { openDb } from '@/app/(setup)/lib/db'
import { migrations } from '@/migrations'
import { buildPayloadConfig } from '@/payload.config'
import { resetTestDatabase } from '../helpers/postgres'
import {
  E2E_ADMIN,
  E2E_APP_KEY_FILE,
  E2E_DATABASE_URL,
  E2E_PAYLOAD_SECRET,
  E2E_SITE_NAME,
} from './env'

await resetTestDatabase(E2E_DATABASE_URL)

const payload = await getPayload({
  config: buildPayloadConfig({
    database: { url: E2E_DATABASE_URL },
    secret: E2E_PAYLOAD_SECRET,
  }),
  key: `e2e-prepare:${E2E_DATABASE_URL}`,
})

// Same cast as the setup action: Payload types migrations as `(args: unknown)`
// while its own generator emits typed arguments.
await payload.db.migrate({ migrations: migrations as unknown as Migration[] })

const admin = await payload.create({ collection: 'users', data: E2E_ADMIN })

const client = openDb({ url: E2E_DATABASE_URL })
let appId: string
try {
  ;({ appId } = await createAppRecord(client, {
    appName: E2E_SITE_NAME,
    userId: String(admin.id),
  }))
} finally {
  client.close()
}

mkdirSync(dirname(E2E_APP_KEY_FILE), { recursive: true })
writeFileSync(E2E_APP_KEY_FILE, appId)
payload.logger.info(`e2e: database ready, site ${appId}`)

await payload.destroy()
process.exit(0)
