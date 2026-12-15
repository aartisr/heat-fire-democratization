import assert from 'node:assert/strict';
import test from 'node:test';
import { getHeadingLabel, isMap3D, isMapRotated, normalizeBearing } from '../src/components/map/map-control-model.ts';

test('map control heading model normalizes bearings and handles cardinal sectors', () => {
  assert.equal(normalizeBearing(-90), 270);
  assert.equal(getHeadingLabel(0), 'N');
  assert.equal(getHeadingLabel(45), 'NE');
  assert.equal(getHeadingLabel(180), 'S');
  assert.equal(getHeadingLabel(315), 'NW');
});

test('map control view-state model distinguishes rotation and 3D perspective', () => {
  assert.equal(isMapRotated(0, 0), false);
  assert.equal(isMapRotated(0, 6), true);
  assert.equal(isMap3D(10), false);
  assert.equal(isMap3D(11), true);
});
