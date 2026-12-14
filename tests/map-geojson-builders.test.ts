import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCityBoundaryGeoJson } from '../src/widgets/map-viewport/map-geojson-builders.ts';
import type { CityProfile, NeighborhoodTract } from '../src/shared/schemas/heat.ts';

const city: CityProfile = {
  id: 'phoenix',
  name: 'Phoenix',
  state: 'AZ',
  regionLabel: 'Maricopa Urban Basin',
  center: [-112.074, 33.448],
  zoom: 11,
  pitch: 0,
  bearing: 0,
  baselineMeanTempC: 43,
  targetCanopyPct: 25,
  equityPriorityThreshold: 65,
};

function tract(id: string, polygon: [number, number][][]): NeighborhoodTract {
  return {
    id,
    cityId: 'phoenix',
    name: id,
    district: id,
    fipsCode: id,
    centroid: polygon[0][0],
    polygon,
    landSurfaceTempC: 43,
    ambientDeltaC: 0,
    treeCanopyPct: 20,
    imperviousSurfacePct: 50,
    coolRoofPct: 20,
    medianIncomeUsd: 50000,
    population: 1000,
    elderlyPct: 10,
    asthmaRatePer1k: 10,
    coolingCenterCount: 1,
    heatVulnerabilityIndex: 50,
    equityPriorityTier: 'moderate',
  };
}

test('city boundary derives a closed hull from tract coverage', () => {
  const result = buildCityBoundaryGeoJson(city, [
    tract('a', [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]]),
    tract('b', [[[2, 2], [3, 2], [3, 3], [2, 3], [2, 2]]]),
  ]);
  const feature = result.features[0];
  assert.equal(feature?.geometry.type, 'Polygon');
  assert.deepEqual(feature?.geometry.coordinates[0][0], feature?.geometry.coordinates[0].at(-1));
  assert.equal(feature?.properties?.sourceLabel, 'Derived from mapped tract coverage');
});

test('registered city boundary takes precedence over derived coverage', () => {
  const registeredCity: CityProfile = {
    ...city,
    boundary: {
      sourceLabel: 'Municipal open data',
      geometry: {
        type: 'Polygon',
        coordinates: [[[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]]],
      },
    },
  };
  const result = buildCityBoundaryGeoJson(registeredCity, []);
  assert.equal(result.features.length, 1);
  assert.equal(result.features[0]?.properties?.sourceLabel, 'Municipal open data');
});
