import test from 'node:test';
import assert from 'node:assert/strict';
import { cityMapAssetUrls, getCityEvidenceMetadata } from '../src/entities/city/model/city-data-catalog.ts';
import { CityIdSchema } from '../src/shared/schemas/heat.ts';
import { geometryBounds } from '../src/shared/lib/geo.ts';

test('city asset URLs are derived from one reusable contract', () => {
  assert.deepEqual(cityMapAssetUrls('new-city'), {
    boundary: '/data/boundaries/new-city.geojson',
    tracts: '/data/tracts/new-city.geojson',
    landsat: '/data/thermal/new-city.geojson',
    ecostress: '/data/ecostress/new-city.geojson',
    thermalComparison: '/data/thermal-comparison/new-city.geojson',
  });
});

test('city IDs are extensible data identifiers, not a closed enum', () => {
  assert.equal(CityIdSchema.parse('san-francisco'), 'san-francisco');
  assert.equal(CityIdSchema.safeParse('San Francisco').success, false);
});

test('unknown cities do not inherit another city evidence metadata', () => {
  assert.equal(getCityEvidenceMetadata('new-city'), null);
});

test('geometry bounds are reusable for polygons and geometry collections', () => {
  assert.deepEqual(
    geometryBounds({
      type: 'Polygon',
      coordinates: [[[10, 20], [14, 20], [14, 25], [10, 20]]],
    }),
    [[10, 20], [14, 25]],
  );
  assert.deepEqual(
    geometryBounds({
      type: 'GeometryCollection',
      geometries: [
        { type: 'Point', coordinates: [-5, 2] },
        { type: 'Point', coordinates: [8, 11] },
      ],
    }),
    [[-5, 2], [8, 11]],
  );
});
