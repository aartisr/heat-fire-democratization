import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCoolingSimulationCsvExport } from '../src/features/cooling-simulator/dashboard-model.ts';

test('cooling export model creates a unit-aware CSV data URI and filename', () => {
  const result = buildCoolingSimulationCsvExport([
    {
      tractId: 't1',
      name: 'Central',
      district: 'Downtown',
      baselineTempC: 44,
      projectedTempC: 40,
      tempDropC: 4,
      baselineCanopyPct: 12,
      projectedCanopyPct: 30,
      heatVulnerabilityIndex: 72,
      equityPriorityTier: 'critical',
      population: 1000,
    },
  ], 'phoenix', 18, 'C');

  assert.equal(result.filename, 'phoenix_canopy_cooling_simulation_18pct.csv');
  assert.equal(result.rowCount, 1);
  assert.match(result.content, /Baseline Temp \(°C\)/);
  assert.match(result.content, /"Central","Downtown"/);
});
