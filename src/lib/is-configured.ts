/**
 * Whether this deployment has its required runtime environment variables set.
 *
 * Deliberately a pure environment check with no database access: a database
 * connection string, a secret to sign sessions with, and the id of the seeded
 * app.
 */
export function isConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL && process.env.PAYLOAD_SECRET && process.env.CHAIBUILDER_APP_KEY,
  )
}

/** Environment variables that must be present before the app can serve traffic. */
export function missingRequiredEnv(): string[] {
  return (['DATABASE_URL', 'PAYLOAD_SECRET', 'CHAIBUILDER_APP_KEY'] as const).filter(
    (name) => !process.env[name],
  )
}
