import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoolingScopeOptions,
  COOLING_PRESETS,
  selectActiveCoolingResult,
} from '../src/features/cooling-simulator/cooling-simulator-workbench-model.ts';

const city = { id: 'phoenix', name: 'Phoenix' } as never;
const tracts = [
  { id: 'a', name: 'Central', heatVulnerabilityIndex: 72 },
  { id: 'b', name: 'North', heatVulnerabilityIndex: 44 },
] as never;

test('cooling workbench builds stable all-city and tract scope options', () => {
  assert.deepEqual(buildCoolingScopeOptions(city, tracts), [
    { value: '__all__', label: 'All Phoenix Tracts (2)' },
    { value: 'a', label: 'Central (HVI 72)' },
    { value: 'b', label: 'North (HVI 44)' },
  ]);
});

test('cooling workbench only trusts server results for the active city', () => {
  const instant = { cityId: 'phoenix', scopeLabel: 'instant' } as never;
  const server = { cityId: 'phoenix', scopeLabel: 'server' } as never;
  const stale = { cityId: 'la', scopeLabel: 'stale' } as never;

  assert.equal(selectActiveCoolingResult(server, 'phoenix', instant), server);
  assert.equal(selectActiveCoolingResult(stale, 'phoenix', instant), instant);
  assert.equal(selectActiveCoolingResult(undefined, 'phoenix', instant), instant);
});

test('cooling presets remain additive and carry only intervention parameters', () => {
  assert.equal(COOLING_PRESETS.length, 3);
  assert.deepEqual(Object.keys(COOLING_PRESETS[0].params).sort(), [
    'canopyIncreasePct',
    'coolRoofAdoptionPct',
    'newCoolingCenters',
    'reflectivePavementPct',
  ]);
});
