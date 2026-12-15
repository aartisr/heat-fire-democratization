import assert from 'node:assert/strict';
import test from 'node:test';
import { buildCoolingChartA11ySummary, buildCoolingChartLayout, convertCoolingDrop, convertCoolingTemperature, formatCoolingBarLabel, getCoolingBarStroke, getCoolingBarStrokeWidth, getCoolingChartAnimationDuration, getCoolingChartKeyboardAction } from '../src/features/cooling-simulator/cooling-chart-model.ts';

const item = { baselineTempC: 44, projectedTempC: 40, tempDropC: 4 };

test('cooling chart model converts Celsius values without mixing units', () => {
  assert.equal(convertCoolingDrop(5, 'F'), 9);
  assert.equal(convertCoolingTemperature(40, 'F'), 104);
  assert.equal(convertCoolingDrop(5, 'C'), 5);
});

test('cooling chart layout keeps a usable viewport and comparison domain', () => {
  const layout = buildCoolingChartLayout({ data: [item] as never, width: 760, height: 380, comparisonMode: true, temperatureUnit: 'C' });
  assert.deepEqual(layout.margin, { top: 32, right: 28, bottom: 82, left: 66 });
  assert.equal(layout.innerWidth, 666);
  assert.equal(layout.innerHeight, 266);
  assert.equal(layout.minValue, 18);
  assert.equal(layout.maxValue, 46.64);
});

test('cooling chart honors reduced-motion preferences without changing geometry', () => {
  assert.equal(getCoolingChartAnimationDuration(true), 0);
  assert.equal(getCoolingChartAnimationDuration(false), 260);
});

test('cooling chart visual state prioritizes selection, then hover, then tier styling', () => {
  assert.equal(getCoolingBarStroke({ tractId: 'a', selectedTractId: 'a', hoveredTractId: 'a', critical: false }), '#1D4ED8');
  assert.equal(getCoolingBarStrokeWidth({ tractId: 'a', selectedTractId: 'a', hoveredTractId: null }), 2.5);
  assert.equal(getCoolingBarStroke({ tractId: 'b', selectedTractId: null, hoveredTractId: 'b', critical: false }), '#1D4ED8');
  assert.equal(getCoolingBarStrokeWidth({ tractId: 'b', selectedTractId: null, hoveredTractId: 'b' }), 1.5);
  assert.equal(getCoolingBarStroke({ tractId: 'c', critical: true }), '#047857');
  assert.equal(getCoolingBarStroke({ tractId: 'd', critical: false }), 'transparent');
});

test('cooling chart labels preserve the displayed unit convention', () => {
  assert.equal(formatCoolingBarLabel(5, 'C'), '-5.0°');
  assert.equal(formatCoolingBarLabel(5, 'F'), '-9.0°');
});

test('cooling chart accessibility summary describes mode, units, count, and selection', () => {
  assert.equal(
    buildCoolingChartA11ySummary({ count: 3, comparisonMode: true, temperatureUnit: 'F', selectedTractId: 'tract-7' }),
    'Neighborhood cooling chart showing 3 neighborhoods with baseline and projected surface temperatures in °F. Selected neighborhood: tract-7.',
  );
});

test('cooling chart keyboard contract supports selection, navigation, and dismissal', () => {
  assert.equal(getCoolingChartKeyboardAction('Enter'), 'select');
  assert.equal(getCoolingChartKeyboardAction(' '), 'select');
  assert.equal(getCoolingChartKeyboardAction('ArrowLeft'), 'previous');
  assert.equal(getCoolingChartKeyboardAction('ArrowDown'), 'next');
  assert.equal(getCoolingChartKeyboardAction('Escape'), 'clear');
  assert.equal(getCoolingChartKeyboardAction('Tab'), null);
});
