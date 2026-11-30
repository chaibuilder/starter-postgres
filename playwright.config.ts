import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'
import {
  E2E_APP_KEY_FILE,
  E2E_BASE_URL,
  E2E_DATABASE_URL,
  E2E_PAYLOAD_SECRET,
  E2E_PORT,
} from './tests/e2e/env'

/**
 * See https://playwright.dev/docs/test-configuration.
 *
 * The suite runs against its own server (port 3100) and its own database
 * (`<TEST_DATABASE_URL>_e2e`), rebuilt before every run by
 * `tests/e2e/prepare-db.ts`. Nothing here reads or writes the `DATABASE_URL`
 * in `.env`, and a dev server already running on port 3000 is left alone.
 */
export default defineConfig({
  testDir: './tests/e2e',
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : undefined,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    baseURL: E2E_BASE_URL,
    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  webServer: {
    // Prepare the database first, then hand the seeded site's id to the server.
    command: [
      'node scripts/generate-chaistyles.mjs',
      'pnpm payload run tests/e2e/prepare-db.ts',
      `CHAIBUILDER_APP_KEY="$(cat ${E2E_APP_KEY_FILE})" pnpm exec next dev --port ${E2E_PORT}`,
    ].join(' && '),
    url: `${E2E_BASE_URL}/robots.txt`,
    reuseExistingServer: false,
    timeout: 180_000,
    // Override anything `.env` provides, so the server only ever sees test settings.
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      PAYLOAD_SECRET: E2E_PAYLOAD_SECRET,
      NEXT_PUBLIC_SERVER_URL: E2E_BASE_URL,
      PAYLOAD_DB_PUSH: 'false',
      // Empty bucket name = uploads stay local; real S3 credentials are never used.
      BUCKET_NAME: '',
      NODE_OPTIONS: '--no-deprecation',
    },
  },
})
