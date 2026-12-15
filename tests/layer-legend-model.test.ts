import test from 'node:test';
import assert from 'node:assert/strict';
import {
  countVisibleGeoLayers,
  DEFAULT_GEO_LAYER_CONTROLS,
  hasModifiedGeoLayerControls,
  updateGeoLayerControls,
} from '../src/components/map/layer-legend-model.ts';

test('layer legend model updates one layer without mutating the source', () => {
  const next = updateGeoLayerControls(DEFAULT_GEO_LAYER_CONTROLS, 'heatIsland', {
    visible: false,
    opacity: 0.4,
  });

  assert.equal(DEFAULT_GEO_LAYER_CONTROLS.heatIsland.visible, true);
  assert.deepEqual(next.heatIsland, { visible: false, opacity: 0.4 });
  assert.deepEqual(next.treeCanopy, DEFAULT_GEO_LAYER_CONTROLS.treeCanopy);
});

test('layer legend model derives visible counts and meaningful reset state', () => {
  assert.equal(countVisibleGeoLayers(DEFAULT_GEO_LAYER_CONTROLS), 3);
  assert.equal(hasModifiedGeoLayerControls(DEFAULT_GEO_LAYER_CONTROLS), false);

  const changed = updateGeoLayerControls(DEFAULT_GEO_LAYER_CONTROLS, 'sensors', {
    opacity: 0.5,
  });
  assert.equal(countVisibleGeoLayers(changed), 3);
  assert.equal(hasModifiedGeoLayerControls(changed), true);
});
