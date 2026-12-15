import type { Page, Route } from '@playwright/test';

const city = (id: string, name: string, state: string) => ({
  id,
  name,
  state,
  regionLabel: `${name} metropolitan atlas`,
  center: [-112.074, 33.448] as [number, number],
  zoom: 9.5,
  pitch: 35,
  bearing: -8,
  baselineMeanTempC: 42.1,
  targetCanopyPct: 25,
  equityPriorityThreshold: 60,
});

const cities = [
  city('phoenix', 'Phoenix', 'AZ'),
  city('nyc', 'New York', 'NY'),
  city('la', 'Los Angeles', 'CA'),
];

export async function mockAtlasApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const cityId = path.match(/\/cities\/([^/]+)/)?.[1] ?? 'phoenix';

    if (path === '/api/cities') return json(route, { cities });
    if (path.endsWith('/cartography')) return json(route, { features: [] });
    if (path.endsWith('/tracts')) return json(route, { tracts: [] });
    if (path.endsWith('/sensors')) return json(route, { sensors: [] });
    if (path.endsWith('/reports')) return json(route, { reports: [] });
    if (path.endsWith('/plugins')) return json(route, { plugins: [] });
    if (path.endsWith('/alerts')) return json(route, { alerts: [] });
    if (path.endsWith('/analytics')) {
      return json(route, {
        summary: {
          cityId,
          tractCount: 0,
          meanSurfaceTempC: 42.1,
          maxSurfaceTempC: 48.2,
          meanCanopyPct: 18.4,
          criticalTractCount: 0,
        },
      });
    }
    if (path.endsWith('/multihazard/preview')) {
      return json(route, {
        result: {
          reachablePopulation: 0,
          unmetRefugeDemand: 0,
          medianRouteMinutes: 0,
          routeConfidence: 0,
          availableRefugeCapacity: 0,
          openRefugeSites: 0,
        },
      });
    }
    return route.fallback();
  });
}

async function json(route: Route, body: unknown) {
  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
}
