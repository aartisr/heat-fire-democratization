import assert from 'node:assert/strict';
import test from 'node:test';
import { buildGeoMapLegendMetadata } from '../src/components/map/geo-map-legend-model.ts';
import type { CityAnalyticsSummary } from '../src/shared/schemas/heat.ts';

test('GeoMap legend metadata is explicit and formatted from analytics', () => {
  const result = buildGeoMapLegendMetadata({
    minSurfaceTempC: 36.04, meanSurfaceTempC: 42.26, maxSurfaceTempC: 49.96,
    tractCount: 12, activeSensorCount: 5,
  } as CityAnalyticsSummary);
  assert.deepEqual(result, {
    heatRangeLabels: { cool: '36.0°C', base: 'Mean 42.3°C', severe: '50.0°C' },
    subtitle: '12 tracts · 5 sensors',
  });
});

test('GeoMap legend metadata stays empty when analytics are unavailable', () => {
  assert.deepEqual(buildGeoMapLegendMetadata(null), { heatRangeLabels: undefined, subtitle: undefined });
});
