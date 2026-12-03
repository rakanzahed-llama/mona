import { expect, test } from '@playwright/test'

test('app shell renders', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Money, calmly. On your own terms.')
  await expect(page.getByRole('link', { name: 'Get started' })).toBeVisible()
})
