// Any setup scripts you might need go here

// Load .env files
import 'dotenv/config'
import { TEST_DATABASE_URL } from './tests/helpers/postgres'

// Integration tests must never write to the real (remote) DATABASE_URL from
// .env. Point Payload at a disposable local Postgres database with schema push
// on so tables are created on the fresh schema (wiped per run in
// vitest.globalSetup).
process.env.DATABASE_URL = TEST_DATABASE_URL
process.env.PAYLOAD_DB_PUSH = 'true'

// Start every suite as an unconfigured site, whatever the developer's .env
// holds. Otherwise a real site's app key makes the setup wizard report "already
// set up", and real bucket credentials switch uploads to S3. Suites that need
// one of these set it themselves.
for (const name of [
  'CHAIBUILDER_APP_KEY',
  'PAYLOAD_SECRET',
  'BUCKET_NAME',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'S3_ENDPOINT',
  'S3_REGION',
]) {
  delete process.env[name]
}
