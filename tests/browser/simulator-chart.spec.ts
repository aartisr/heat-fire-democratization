import { expect, test } from '@playwright/test';
import { mockAtlasApi } from './fixtures';

test('renders cooling bars in the production bundle', async ({ page }) => {
  await mockAtlasApi(page);
  await page.route('**/api/cities/*/tracts**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tracts: [{
      id: 'tract-1', cityId: 'phoenix', name: 'Central Phoenix', district: 'Central',
      fipsCode: '04013000100', centroid: [-112.074, 33.448], polygon: [],
      landSurfaceTempC: 43, ambientDeltaC: 2, treeCanopyPct: 12,
      imperviousSurfacePct: 70, coolRoofPct: 10, medianIncomeUsd: 48000,
      population: 2400, elderlyPct: 12, asthmaRatePer1k: 8,
      coolingCenterCount: 1, heatVulnerabilityIndex: 75,
      equityPriorityTier: 'critical',
    }] }),
  }));

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/simulator');

  await expect(page.locator('.cooling-bar')).toHaveCount(1);
  await expect(page.locator('.cooling-bar')).toHaveAttribute('height', /^(?!0(?:\.0+)?$)\d/);
  await page.getByRole('button', { name: 'Before vs After' }).click();
  await expect(page.locator('.baseline-bar')).toHaveCount(1);
  await expect(page.locator('.projected-bar')).toHaveCount(1);
  await expect(page.getByText('Something went wrong!')).toHaveCount(0);
  expect(errors).toEqual([]);
});
