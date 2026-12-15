import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMapViewportState,
  buildMapFitRequest,
  getMapPopupPosition,
  isMapLayerVisible,
  MAP_SOURCE_IDS,
} from '../src/shared/map/map-contracts.ts';

test('map viewport contract supplies stable 2D defaults', () => {
  assert.deepEqual(
    buildMapViewportState({ center: [-112.07, 33.45], zoom: 10 }),
    { center: [-112.07, 33.45], zoom: 10, pitch: 0, bearing: 0 },
  );
});

test('map viewport contract preserves explicit orientation', () => {
  assert.deepEqual(
    buildMapViewportState({
      center: [-71.06, 42.36],
      zoom: 12,
      pitch: 38,
      bearing: 15,
    }),
    { center: [-71.06, 42.36], zoom: 12, pitch: 38, bearing: 15 },
  );
});

test('map layer visibility contract applies explicit values and safe defaults', () => {
  const visibility = { 'city-boundary': false, 'thermal-polygons': true };
  assert.equal(isMapLayerVisible(visibility, 'city-boundary'), false);
  assert.equal(isMapLayerVisible(visibility, 'thermal-polygons'), true);
  assert.equal(isMapLayerVisible(visibility, 'missing-layer'), true);
  assert.equal(isMapLayerVisible(visibility, 'missing-layer', false), false);
});

test('map source contract keeps authoritative source IDs stable', () => {
  assert.equal(MAP_SOURCE_IDS.cityBoundary, 'city-boundary');
  assert.equal(MAP_SOURCE_IDS.landsatThermal, 'landsat-thermal');
  assert.equal(MAP_SOURCE_IDS.ecostressThermal, 'ecostress-thermal');
  assert.equal(MAP_SOURCE_IDS.thermalComparison, 'thermal-comparison');
});

test('map popup contract clamps hover cards to a usable viewport position', () => {
  assert.deepEqual(getMapPopupPosition({ x: 600, y: 4 }, 480), { x: 480, y: 12 });
});

test('map fit contract preserves bounds and safe animation intent', () => {
  const request = buildMapFitRequest({
    bounds: [[-112.2, 33.3], [-111.9, 33.6]],
    padding: { top: 52, right: 32, bottom: 48, left: 360 },
    maxZoom: 13,
    duration: 350,
  });
  assert.deepEqual(request, {
    bounds: [[-112.2, 33.3], [-111.9, 33.6]],
    padding: { top: 52, right: 32, bottom: 48, left: 360 },
    maxZoom: 13,
    duration: 350,
    essential: true,
  });
});
