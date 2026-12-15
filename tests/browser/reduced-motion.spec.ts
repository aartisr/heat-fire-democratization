import { expect, test } from '@playwright/test';
import { mockAtlasApi } from './fixtures';

test('renders the explorer under reduced-motion preferences', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockAtlasApi(page);
  await page.goto('/explorer');
  await expect(page.getByRole('heading', { name: 'Heat equity explorer' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Temperature scale' })).toBeVisible();
});
