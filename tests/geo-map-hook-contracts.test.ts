import assert from 'node:assert/strict';
import test from 'node:test';
import { getGeoMapLayerPlan } from '../src/components/map/geo-map-layer-plan.ts';
import { parseGeoMapLayerControls } from '../src/components/map/use-geo-map-url-state.ts';
import type { GeoLayerControls } from '../src/components/map/LayerLegend.tsx';

const controls: GeoLayerControls = {
  heatIsland: { visible: true, opacity: 0.7 },
  treeCanopy: { visible: false, opacity: 0.4 },
  sensors: { visible: true, opacity: 0.8 },
};

test('GeoMap URL contract preserves defaults and ignores malformed state', () => {
  assert.deepEqual(parseGeoMapLayerControls('{"sensors":{"visible":false,"opacity":0.2}}', controls), { ...controls, sensors: { visible: false, opacity: 0.2 } });
  assert.deepEqual(parseGeoMapLayerControls('{bad', controls), controls);
  assert.deepEqual(parseGeoMapLayerControls(null, controls), controls);
});

test('GeoMap layer plan applies the interactive switch consistently', () => {
  assert.deepEqual(getGeoMapLayerPlan(controls, false), { heat: { visible: false, opacity: 0.7 }, canopy: { visible: false, civicVisible: false, opacity: 0.4 }, sensors: { visible: false, opacity: 0.8 }, reportsVisible: false });
  assert.equal(getGeoMapLayerPlan(controls, true).canopy.civicVisible, false);
});
