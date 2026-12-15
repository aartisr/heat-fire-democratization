import assert from 'node:assert/strict';
import test from 'node:test';
import { buildActiveMapLayers } from '../src/features/map-layers/plugin-registry-model.ts';
import { rankPriorityTracts } from '../src/features/layer-control/layer-registry-model.ts';
import type { NeighborhoodTract } from '../src/shared/schemas/heat.ts';

test('layer registry ranks filtered tracts without mutating input', () => {
  const tracts = [
    { id: 'a', heatVulnerabilityIndex: 40 },
    { id: 'b', heatVulnerabilityIndex: 80 },
    { id: 'c', heatVulnerabilityIndex: 60 },
  ] as unknown as NeighborhoodTract[];

  assert.deepEqual(rankPriorityTracts(tracts, 50).map((tract) => tract.id), ['b', 'c']);
  assert.deepEqual(tracts.map((tract) => tract.id), ['a', 'b', 'c']);
});

test('map plugin registry model respects defaults, visibility, and composite layers', () => {
  const context = {} as never;
  const plugins = [
    { id: 'default-on', defaultVisible: true, createLayer: () => ({ id: 'one' }) },
    { id: 'default-off', defaultVisible: false, createLayer: () => ({ id: 'two' }) },
    { id: 'composite', defaultVisible: true, createLayer: () => [{ id: 'three' }, { id: 'four' }] },
  ] as never;
  assert.deepEqual(buildActiveMapLayers(plugins, { 'default-on': false, composite: true }, context).map((layer) => layer.id), ['three', 'four']);
});
