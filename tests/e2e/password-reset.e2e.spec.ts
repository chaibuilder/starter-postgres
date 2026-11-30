import { expect, test } from '@playwright/test'
import { adminUrl, getAdminRoute } from '@/utilities/adminRoute'

const adminRoute = getAdminRoute()

test.describe('Password reset UI', () => {
  test('login page links to forgot password form', async ({ page }) => {
    await page.goto(adminUrl('login'))

    const forgotLink = page.getByRole('link', { name: /forgot/i })
    await expect(forgotLink).toBeVisible()
    await forgotLink.click()

    await expect(page).toHaveURL(new RegExp(`${adminRoute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/forgot`))
    await expect(page.getByRole('heading', { name: /forgot/i })).toBeVisible()
  })

  test('forgot password form accepts email submission', async ({ page }) => {
    await page.goto(adminUrl('forgot'))

    await page.fill('#field-email', 'dev@chaibuilder.com')
    await page.click('button[type="submit"]')

    // Payload replaces the form with the same confirmation whether or not the
    // email belongs to an account, so it cannot be used to probe for users.
    await expect(page.getByRole('heading', { name: 'Email Sent' })).toBeVisible()
  })
})
