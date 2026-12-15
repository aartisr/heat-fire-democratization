import assert from 'node:assert/strict';
import test from 'node:test';
import type { FeatureCollection } from 'geojson';
import { createUrbanMapStyle } from '../src/widgets/map-viewport/urban-map-style.ts';
import type { CityProfile } from '../src/shared/schemas/heat.ts';

const empty: FeatureCollection = { type: 'FeatureCollection', features: [] };
const city = {
  id: 'phoenix', name: 'Phoenix', center: [-112.074, 33.448], zoom: 11,
  pitch: 38, bearing: -10, baselineMeanTempC: 43,
} as CityProfile;

test('UrbanHeatMap style factory exposes stable evidence and fallback contracts', () => {
  const style = createUrbanMapStyle({
    city,
    tracts: [],
    sensors: [],
    reports: [],
    cartography: [],
    officialTracts: empty,
    landsatThermal: empty,
    ecostressThermal: empty,
    thermalComparison: empty,
    mapExtrusion3D: true,
  });

  assert.deepEqual(
    ['city-boundary', 'census-tracts', 'landsat-thermal', 'ecostress-thermal', 'thermal-comparison'],
    ['city-boundary', 'census-tracts', 'landsat-thermal', 'ecostress-thermal', 'thermal-comparison'].filter((id) => id in style.sources),
  );
  const layerIds = style.layers.map((layer) => layer.id);
  ['city-boundary-fill', 'city-boundary-line', 'census-tracts-fill', 'census-tracts-line', 'landsat-thermal-fill', 'ecostress-thermal-fill', 'thermal-comparison-fill', 'fallback-tracts-fill'].forEach((id) => assert.ok(layerIds.includes(id), id));
  assert.equal(style.pitch, 38);
  assert.equal(style.bearing, -10);
});

