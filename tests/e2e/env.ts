import { testDatabaseUrl } from '../helpers/postgres'

/**
 * Everything the end-to-end run needs, in one place. The suite starts its own
 * server on its own port against its own database, so it never reuses a dev
 * server you already have running, and never reads the `DATABASE_URL` in `.env`.
 */
export const E2E_PORT = 3100
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`

/** `<TEST_DATABASE_URL>_e2e`, recreated and migrated on every run. */
export const E2E_DATABASE_URL = testDatabaseUrl('e2e')

export const E2E_PAYLOAD_SECRET = 'chai-e2e-test-secret'
export const E2E_SITE_NAME = 'E2E Test Site'

/** The admin account the prepare step creates. Test-only credentials. */
export const E2E_ADMIN = { email: 'dev@chaibuilder.com', password: 'test' }

/**
 * The site id is generated while seeding, then handed to the server as
 * `CHAIBUILDER_APP_KEY` through this file (git-ignored).
 */
export const E2E_APP_KEY_FILE = 'playwright/.cache/e2e-app-key'
