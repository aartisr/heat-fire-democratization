import { expect, test } from '@playwright/test';
import { mockAtlasApi } from './fixtures';

test.describe('explorer map interaction', () => {
  test.beforeEach(async ({ page }) => {
    await mockAtlasApi(page);
    await page.goto('/explorer');
    await expect(page.getByRole('heading', { name: 'Heat equity explorer' })).toBeVisible();
  });

  test('shows an explicit city-boundary fit action', async ({ page }) => {
    await expect(page.getByRole('button', { name: 'Fit Phoenix boundary in map' })).toBeVisible();
  });

  test('enters and exits map focus mode with an accessible pressed state', async ({ page }) => {
    const focusButton = page.getByRole('button', { name: 'Open map focus mode' });
    await expect(focusButton).toBeVisible();
    await focusButton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Exit map focus mode' })).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Open map focus mode' })).toBeVisible();
  });

  test('switches cities without losing the atlas context', async ({ page }) => {
    await page.getByRole('button', { name: 'New York, NY' }).click();
    await expect(page.getByRole('button', { name: 'Fit New York boundary in map' })).toBeVisible();
  });

  test('supports the evidence and resilience lenses', async ({ page }) => {
    await page.getByRole('button', { name: 'Resilience' }).click();
    await expect(page.getByText('Resilience Lens')).toBeVisible();
    await page.getByRole('button', { name: 'Evidence' }).click();
    await expect(page.getByText('Resilience Lens')).toHaveCount(0);
  });
});
