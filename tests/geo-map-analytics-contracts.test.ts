import assert from 'node:assert/strict';
import test from 'node:test';
import { selectGeoMapAnalytics } from '../src/components/map/use-geo-map-analytics.ts';
import { shouldShowGeoMapHeatmap } from '../src/components/map/use-geo-map-heatmap.ts';
import type { CityAnalyticsSummary } from '../src/shared/schemas/heat.ts';

const summary = { cityId: 'phoenix', tractCount: 10 } as CityAnalyticsSummary;

test('analytics selection prefers explicit data and otherwise uses fetched data', () => {
  assert.equal(selectGeoMapAnalytics(summary, null), summary);
  assert.equal(selectGeoMapAnalytics(undefined, summary), summary);
  assert.equal(selectGeoMapAnalytics(undefined, null), null);
});

test('heatmap visibility requires all safety and data gates', () => {
  assert.equal(shouldShowGeoMapHeatmap({ interactive: true, heatVisible: true, enabled: true, pointCount: 1 }), true);
  assert.equal(shouldShowGeoMapHeatmap({ interactive: false, heatVisible: true, enabled: true, pointCount: 1 }), false);
  assert.equal(shouldShowGeoMapHeatmap({ interactive: true, heatVisible: false, enabled: true, pointCount: 1 }), false);
  assert.equal(shouldShowGeoMapHeatmap({ interactive: true, heatVisible: true, enabled: false, pointCount: 1 }), false);
  assert.equal(shouldShowGeoMapHeatmap({ interactive: true, heatVisible: true, enabled: true, pointCount: 0 }), false);
});
