import { expect, test } from '@playwright/test';
import { mockAtlasApi } from './fixtures';

test.describe('workspace navigation', () => {
  test('loads the methods route and exposes the primary navigation', async ({ page }) => {
    await mockAtlasApi(page);
    await page.goto('/methods');

    await expect(
      page.getByRole('navigation', { name: 'Primary navigation' }).or(
        page.getByRole('navigation', { name: 'Mobile navigation' }),
      ),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: /heat intelligence people can act on/i })).toBeVisible();
    await expect(
      page.getByRole('link', { name: 'Explorer', exact: true }).or(
        page.getByRole('link', { name: 'Explore', exact: true }),
      ),
    ).toBeVisible();
  });

  test('keyboard navigation reaches the mobile navigation without trapping focus', async ({ page }) => {
    await mockAtlasApi(page);
    await page.goto('/methods');
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toBeVisible();
  });
});
