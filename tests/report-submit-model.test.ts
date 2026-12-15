import assert from 'node:assert/strict';
import test from 'node:test';
import { filterReports, filterSensors } from '../src/pages/reports-page-model.ts';
import { buildReportInput, buildSensorInput, resolveReportPin } from '../src/features/citizen-reporting/report-submit-model.ts';
import type { NeighborhoodTract } from '../src/shared/schemas/heat.ts';

const tract = {
  id: 'tract-a', name: 'Alta', centroid: [-112.1, 33.4],
} as NeighborhoodTract;

test('report pin prefers the picked map coordinate and falls back to tract centroid', () => {
  assert.deepEqual(resolveReportPin([-112.2, 33.5], tract), [-112.2, 33.5]);
  assert.deepEqual(resolveReportPin(null, tract), [-112.1, 33.4]);
});

test('report submit model normalizes coordinates and numeric fields', () => {
  assert.deepEqual(buildReportInput({
    cityId: 'phoenix', tract, pin: [-112.123456, 33.456789], severity: 'high',
    surfaceContext: 'asphalt', ambientEstimateC: '42.5', description: 'Hot pavement', reporterRole: 'resident',
  }), {
    cityId: 'phoenix', tractId: 'tract-a', neighborhood: 'Alta', lat: 33.45679, lng: -112.12346,
    severity: 'high', surfaceContext: 'asphalt', ambientEstimateC: 42.5,
    description: 'Hot pavement', reporterRole: 'resident',
  });
});

test('sensor submit model keeps the domain payload separate from form strings', () => {
  const result = buildSensorInput({
    cityId: 'phoenix', tract, pin: [-112.1, 33.4], label: 'Shade Post',
    sensorType: 'community_iot', sensorTempC: '41.2', humidityPct: '22', installedBy: 'Community Lab',
  });
  assert.equal(result.currentTempC, 41.2);
  assert.equal(result.humidityPct, 22);
  assert.equal(result.tractId, 'tract-a');
});

test('reports page filters are pure and preserve source ordering', () => {
  const reports = [
    { severity: 'high' },
    { severity: 'moderate' },
    { severity: 'high' },
  ] as never;
  const sensors = [
    { sensorType: 'community_iot' },
    { sensorType: 'municipal_station' },
  ] as never;
  assert.deepEqual(filterReports(reports, 'high').map((report: { severity: string }) => report.severity), ['high', 'high']);
  assert.deepEqual(filterSensors(sensors, 'municipal_station').map((sensor: { sensorType: string }) => sensor.sensorType), ['municipal_station']);
  assert.equal(filterReports(reports, 'all'), reports);
  assert.equal(filterSensors(sensors, 'all'), sensors);
});
