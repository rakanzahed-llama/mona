import { expect, test } from '@playwright/test'

test('app shell renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Know what you can spend. Feel steady again.')
  await expect(page.getByRole('link', { name: 'Create account' })).toBeVisible()
})
