import test from 'node:test';
import assert from 'node:assert/strict';
import { selectThermalWisps } from '../src/widgets/map-viewport/urban-map-scenario-model.ts';

const tract = (id: string, temp: number) => ({
  id, cityId: 'phoenix', name: id, district: 'North', fipsCode: id,
  centroid: [-112, 33] as [number, number],
  polygon: [[[-112, 33], [-112, 33.01], [-111.99, 33.01]] as [number, number][]],
  landSurfaceTempC: temp, ambientDeltaC: 2, treeCanopyPct: 10,
  imperviousSurfacePct: 70, coolRoofPct: 15, medianIncomeUsd: 50000,
  population: 1000, elderlyPct: 12, asthmaRatePer1k: 8,
  coolingCenterCount: 1, heatVulnerabilityIndex: 50,
  equityPriorityTier: 'moderate' as const,
});

test('thermal wisp selection is thresholded, sorted, capped, and non-mutating', () => {
  const input = [tract('cool', 40), tract('hot', 45), tract('hottest', 47), tract('below', 41)];
  const result = selectThermalWisps(input, 43, 1.5, 2);
  assert.deepEqual(result.map((item) => item.id), ['hottest', 'hot']);
  assert.deepEqual(input.map((item) => item.id), ['cool', 'hot', 'hottest', 'below']);
});
