import { test, expect, Page } from '@playwright/test'
import { login } from '../helpers/login'
import { adminUrl, getAdminRoute } from '@/utilities/adminRoute'
import { E2E_ADMIN } from './env'

const adminRoute = getAdminRoute()
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

test.describe('Admin Panel', () => {
  let page: Page

  // The admin account is created by tests/e2e/prepare-db.ts before the server starts.
  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext()
    page = await context.newPage()

    await login({ page, user: E2E_ADMIN })
  })

  test('can navigate to dashboard', async () => {
    await page.goto(adminRoute)
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(adminRoute)}/?$`))
    await expect(page.getByRole('heading', { name: 'Collections' })).toBeVisible()
  })

  test('can navigate to list view', async () => {
    await page.goto(adminUrl('collections', 'users'))
    await expect(page).toHaveURL(new RegExp(`${escapeRegExp(adminUrl('collections', 'users'))}`))
    const listViewArtifact = page.locator('h1', { hasText: 'Users' }).first()
    await expect(listViewArtifact).toBeVisible()
  })

  test('can navigate to edit view', async () => {
    await page.goto(adminUrl('collections', 'users', 'create'))
    await expect(page).toHaveURL(
      new RegExp(`${escapeRegExp(adminRoute)}/collections/users/[a-zA-Z0-9-_]+`),
    )
    await expect(page.locator('#field-email')).toBeVisible()
  })
})
