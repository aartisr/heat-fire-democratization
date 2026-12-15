import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInteractiveMapSensorFilterOptions } from '../src/features/layer-control/interactive-map-legend-model.ts';

test('interactive map sensor filters derive stable labels from current counts', () => {
  assert.deepEqual(buildInteractiveMapSensorFilterOptions(8, 5, 3), [
    { id: 'all', label: 'All (8)' },
    { id: 'community_iot', label: 'IoT (5)' },
    { id: 'municipal_station', label: 'City (3)' },
  ]);
});
