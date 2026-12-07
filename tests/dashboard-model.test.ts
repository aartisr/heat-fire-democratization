import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNeighborhoodCoolingData,
  filterAndSortNeighborhoodCoolingData,
  meanProjectedCanopy,
} from '../src/features/cooling-simulator/dashboard-model.ts';
import type { NeighborhoodTract, SimulationResult } from '../src/shared/schemas/heat.ts';

const tracts = [
  {
    id: 'tract-a', name: 'Alta', district: 'North', landSurfaceTempC: 41,
    treeCanopyPct: 12, heatVulnerabilityIndex: 0.92, equityPriorityTier: 'critical', population: 1200,
  },
  {
    id: 'tract-b', name: 'Beacon', district: 'South', landSurfaceTempC: 36,
    treeCanopyPct: 28, heatVulnerabilityIndex: 0.44, equityPriorityTier: 'moderate', population: 800,
  },
] as NeighborhoodTract[];

const simulationResult = {
  affectedTracts: [{ tractId: 'tract-a', projectedTempC: 38, tempDropC: 3 }],
} as SimulationResult;

test('dashboard model merges simulation output with tract defaults', () => {
  const rows = buildNeighborhoodCoolingData(tracts, simulationResult, 8);
  assert.deepEqual(rows.map((row) => [row.tractId, row.projectedTempC, row.tempDropC]), [
    ['tract-a', 38, 3],
    ['tract-b', 36, 0],
  ]);
  assert.equal(rows[0]?.projectedCanopyPct, 20);
});

test('dashboard model filters by tier and search, then sorts without mutating input', () => {
  const rows = buildNeighborhoodCoolingData(tracts, simulationResult, 0);
  const filtered = filterAndSortNeighborhoodCoolingData(rows, 'all', 'south', 'hvi-desc');
  assert.deepEqual(filtered.map((row) => row.name), ['Beacon']);
  assert.deepEqual(rows.map((row) => row.name), ['Alta', 'Beacon']);
});

test('dashboard model caps canopy projections and handles empty inputs', () => {
  assert.equal(meanProjectedCanopy(tracts, 80), 100);
  assert.equal(meanProjectedCanopy([], 80), 0);
});
