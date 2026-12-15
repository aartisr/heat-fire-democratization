import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCartographyGeoJson,
  buildCivicGridGeoJson,
  extractHotspotsFromTractsGeoJson,
  reportsToGeoJson,
  tractsToGeoJson,
} from '../src/components/map/geo-map-builders.ts';
import type { NeighborhoodTract } from '../src/shared/schemas/heat.ts';

test('legacy GeoMap civic builders produce deterministic layer collections', () => {
  const grid = buildCivicGridGeoJson([-112, 33]);
  assert.equal(grid.type, 'FeatureCollection');
  assert.equal(grid.features.length, 48);
  assert.equal(grid.features[0]?.geometry.type, 'LineString');

  const cartography = buildCartographyGeoJson([
    { kind: 'water', name: 'River', coordinates: [[[-112, 33], [-111.9, 33], [-111.9, 33.1], [-112, 33]]] },
    { kind: 'park', name: 'Park', coordinates: [[[-112, 33], [-111.9, 33], [-111.9, 33.1], [-112, 33]]] },
  ], 'water');
  assert.equal(cartography.features.length, 1);
  assert.equal(cartography.features[0]?.properties?.name, 'River');
});

test('legacy GeoMap hotspot extraction normalizes heat and vulnerability', () => {
  const result = extractHotspotsFromTractsGeoJson({
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', properties: { id: 'cool', landSurfaceTempC: 35, heatVulnerabilityIndex: 20 }, geometry: { type: 'Point', coordinates: [-112, 33] } },
      { type: 'Feature', properties: { id: 'hot', landSurfaceTempC: 45, heatVulnerabilityIndex: 90 }, geometry: { type: 'Polygon', coordinates: [[[-112, 33], [-111.9, 33], [-111.9, 33.1], [-112, 33]]] } },
    ],
  });
  assert.equal(result.length, 2);
  assert.equal(result[0]?.tractId, 'cool');
  assert.ok((result[1]?.intensityWeight ?? 0) > (result[0]?.intensityWeight ?? 0));
});

test('legacy GeoMap data builders preserve source fields and color thresholds', () => {
  const tract = {
    id: 'tract-a', name: 'Alta', district: 'North', landSurfaceTempC: 48,
    treeCanopyPct: 8, heatVulnerabilityIndex: 90, equityPriorityTier: 'critical',
    population: 1000, polygon: [[[-112, 33], [-111.9, 33], [-111.9, 33.1], [-112, 33]]],
  } as NeighborhoodTract;
  const tracts = tractsToGeoJson([tract], 43);
  assert.equal(tracts.features[0]?.properties?.fillColor, '#DC2626');

  const reports = reportsToGeoJson([{
    id: 'report-1', cityId: 'phoenix', tractId: 'tract-a', neighborhood: 'Alta', severity: 'extreme',
    surfaceContext: 'asphalt', ambientEstimateC: 44, lng: -112, lat: 33,
    description: 'Heat exposure reported', reporterRole: 'resident', reportedAt: '2026-01-01T00:00:00.000Z',
  }]);
  assert.equal(reports.features[0]?.properties?.color, '#B91C1C');
});
