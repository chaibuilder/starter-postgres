import type { Page } from '@playwright/test'
import { adminUrl } from '@/utilities/adminRoute'

export interface LoginOptions {
  page: Page
  user: {
    email: string
    password: string
  }
}

/**
 * Logs the user into the admin panel via the login page. Paths are relative to
 * the Playwright `baseURL`. A successful login lands in the visual editor.
 */
export async function login({ page, user }: LoginOptions): Promise<void> {
  await page.goto(adminUrl('login'))

  await page.fill('#field-email', user.email)
  await page.fill('#field-password', user.password)
  await page.click('button[type="submit"]')

  await page.waitForURL((url) => url.pathname === adminUrl('editor'), { timeout: 60_000 })
}
