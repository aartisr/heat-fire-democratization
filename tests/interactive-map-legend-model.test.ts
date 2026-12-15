import assert from 'node:assert/strict';
import test from 'node:test';
import { buildInteractiveMapLegendStats, hasCustomInteractiveMapLegendFilters } from '../src/features/layer-control/interactive-map-legend-model.ts';

const tract = (canopy: number, hvi: number) => ({ treeCanopyPct: canopy, heatVulnerabilityIndex: hvi });
const sensor = (sensorType: 'community_iot' | 'municipal_station') => ({ sensorType });

test('legend statistics classify canopy, filtered tracts, and sensor stewards', () => {
  assert.deepEqual(buildInteractiveMapLegendStats([tract(25, 30), tract(15, 60), tract(5, 80)] as never, [sensor('community_iot'), sensor('municipal_station'), sensor('community_iot')] as never, 50), {
    denseCanopy: 1, moderateCanopy: 1, lowCanopy: 1, visibleTracts: 2, communitySensors: 2, municipalSensors: 1,
  });
});

test('legend reset affordance only appears for meaningful custom filters', () => {
  assert.equal(hasCustomInteractiveMapLegendFilters(0, 0.78, 'all'), false);
  assert.equal(hasCustomInteractiveMapLegendFilters(5, 0.78, 'all'), true);
  assert.equal(hasCustomInteractiveMapLegendFilters(0, 0.78, 'community_iot'), true);
});
