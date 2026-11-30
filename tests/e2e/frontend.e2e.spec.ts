import { test, expect } from '@playwright/test'
import { E2E_SITE_NAME } from './env'

test.describe('Frontend', () => {
  test('can go on homepage', async ({ page }) => {
    await page.goto('/')

    // The homepage seeded by /setup (and by tests/e2e/prepare-db.ts).
    await expect(page).toHaveTitle(new RegExp(E2E_SITE_NAME))
    await expect(page.locator('h1').first()).toContainText(/all set/i)
  })
})
