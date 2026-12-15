import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoolingTooltipState,
  getCoolingTooltipMaxLeft,
  getCoolingTooltipPosition,
} from '../src/features/cooling-simulator/cooling-chart-model.ts';

test('cooling chart tooltip position is relative to the chart container', () => {
  assert.deepEqual(
    getCoolingTooltipPosition({ clientX: 640, clientY: 280 }, { left: 100, top: 40 }),
    { x: 540, y: 240 },
  );
});

test('cooling chart tooltip stays inside a usable horizontal range', () => {
  assert.equal(getCoolingTooltipMaxLeft(760), 480);
  assert.equal(getCoolingTooltipMaxLeft(200), 16);
});

test('cooling chart tooltip state keeps the datum and pointer coordinates together', () => {
  const item = {
    tractId: 'tract-1',
    name: 'Central',
  } as Parameters<typeof buildCoolingTooltipState>[0];

  assert.deepEqual(
    buildCoolingTooltipState(item, { clientX: 210, clientY: 160 }, { left: 10, top: 20 }),
    { item, x: 200, y: 140 },
  );
});
