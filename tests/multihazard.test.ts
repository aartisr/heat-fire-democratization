import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SYNTHETIC_MULTIHAZARD_BUNDLE,
  SYNTHETIC_MOBILITY_EDGES,
  SYNTHETIC_REFUGE_SITES,
} from '../src/shared/data/multihazard-fixtures.ts';
import { assessMultihazardReadiness, assessMultihazardSourceReadiness, attachMultihazardSourceReadiness } from '../src/core/domain/multihazard-validation.ts';
import { getMultihazardSourceStatuses } from '../src/server/data/multihazard-source-catalog.ts';
import { runMultihazardScenario } from '../src/core/domain/multihazard-model.ts';
import { analyzeHeatFireResilience } from '../src/core/domain/heat-fire-resilience.ts';
import type { MultihazardScenarioInput } from '../src/shared/schemas/multihazard.ts';
import { createApiApp } from '../src/server/app.ts';

const population = [
  { nodeId: 'west', population: 10_000, heatPriority: 0.9, smokeIndex: 0.62, perimeterExposure: 0.85 },
  { nodeId: 'central', population: 8_000, heatPriority: 0.7, smokeIndex: 0.38, perimeterExposure: 0.05 },
  { nodeId: 'east', population: 7_000, heatPriority: 0.4, smokeIndex: 0.18, perimeterExposure: 0.05 },
  { nodeId: 'north', population: 5_000, heatPriority: 0.6, smokeIndex: 0.3, perimeterExposure: 0.05 },
];

const baseline: MultihazardScenarioInput = {
  cityId: 'phoenix', smokePenalty: 0, windPenalty: 0, firePenalty: 0,
  trafficMultiplier: 1, closureRate: 0, shelterCapacityMultiplier: 1, seed: 42,
};

test('synthetic bundle is schema-valid but correctly marked partial', () => {
  const readiness = assessMultihazardReadiness(SYNTHETIC_MULTIHAZARD_BUNDLE, new Date('2026-12-07T12:00:00.000Z'));
  assert.equal(readiness.status, 'partial');
  assert.equal(readiness.capability.screening, true);
  assert.equal(readiness.capability.routeComparison, true);
  assert.equal(readiness.capability.operationalUse, false);
  assert.match(readiness.warnings.join(' '), /synthetic/i);
});

test('missing mobility blocks route comparison', () => {
  const readiness = assessMultihazardReadiness({ ...SYNTHETIC_MULTIHAZARD_BUNDLE, mobility: [] });
  assert.equal(readiness.status, 'blocked');
  assert.equal(readiness.capability.screening, false);
  assert.match(readiness.errors.join(' '), /mobility/i);
});

test('invalid refuge capacity is rejected by readiness validation', () => {
  const refugeSites = SYNTHETIC_REFUGE_SITES.map((site, index) => index === 0 ? { ...site, availableCapacityPeople: site.capacityPeople + 1 } : site);
  const readiness = assessMultihazardReadiness({ ...SYNTHETIC_MULTIHAZARD_BUNDLE, refugeSites });
  assert.equal(readiness.status, 'blocked');
  assert.match(readiness.errors.join(' '), /capacity/i);
});

test('scenario output is deterministic for a fixed seed', () => {
  const first = runMultihazardScenario(SYNTHETIC_MOBILITY_EDGES, SYNTHETIC_REFUGE_SITES, population, baseline);
  const second = runMultihazardScenario(SYNTHETIC_MOBILITY_EDGES, SYNTHETIC_REFUGE_SITES, population, baseline);
  assert.deepEqual(first, second);
});

test('higher disruption does not improve reachable population in the fixture', () => {
  const normal = runMultihazardScenario(SYNTHETIC_MOBILITY_EDGES, SYNTHETIC_REFUGE_SITES, population, baseline);
  const stress = runMultihazardScenario(SYNTHETIC_MOBILITY_EDGES, SYNTHETIC_REFUGE_SITES, population, {
    ...baseline, smokePenalty: 1, windPenalty: 1, firePenalty: 2,
    trafficMultiplier: 2, closureRate: 0.8, shelterCapacityMultiplier: 0.5,
  });
  assert.ok(stress.reachablePopulation <= normal.reachablePopulation);
  assert.ok(stress.unmetRefugeDemand >= normal.unmetRefugeDemand);
});

test('heat-fire resilience analysis is reproducible and bounded', () => {
  const tracts = [
    { id: 'a', centroid: [0, 0] as [number, number], landSurfaceTempC: 40, treeCanopyPct: 10 },
    { id: 'b', centroid: [1, 0] as [number, number], landSurfaceTempC: 35, treeCanopyPct: 35 },
    { id: 'c', centroid: [2, 0] as [number, number], landSurfaceTempC: 30, treeCanopyPct: 55 },
  ] as never;
  const first = analyzeHeatFireResilience(tracts, 42);
  const second = analyzeHeatFireResilience(tracts, 42);
  assert.deepEqual(first, second);
  assert.ok(first.meanCoolingAccess >= 0 && first.meanCoolingAccess <= 1);
  assert.ok(first.sinkReliabilityInterval[0] <= first.sinkReliabilityInterval[1]);
});

test('all route links closed produces no reachable population', () => {
  const result = runMultihazardScenario(
    SYNTHETIC_MOBILITY_EDGES.map((edge) => ({ ...edge, closed: true })),
    SYNTHETIC_REFUGE_SITES,
    population,
    baseline,
  );
  assert.equal(result.reachablePopulation, 0);
  assert.ok(result.unmetRefugeDemand > 0);
});

test('zero refuge capacity preserves route access but reports all demand unmet', () => {
  const result = runMultihazardScenario(
    SYNTHETIC_MOBILITY_EDGES,
    SYNTHETIC_REFUGE_SITES,
    population,
    { ...baseline, shelterCapacityMultiplier: 0 },
  );
  assert.equal(result.availableRefugeCapacity, 0);
  assert.equal(result.reachablePopulation, 0);
  assert.ok(result.unmetRefugeDemand > 0);
});

test('no open refuge sites produces a zero-capacity result', () => {
  const result = runMultihazardScenario(
    SYNTHETIC_MOBILITY_EDGES,
    SYNTHETIC_REFUGE_SITES.map((site) => ({ ...site, operatingStatus: 'closed' as const })),
    population,
    baseline,
  );
  assert.equal(result.openRefugeSites, 0);
  assert.equal(result.availableRefugeCapacity, 0);
  assert.equal(result.reachablePopulation, 0);
});

test('stale and low-confidence layers downgrade readiness to partial', () => {
  const stale = {
    ...SYNTHETIC_MULTIHAZARD_BUNDLE,
    layers: SYNTHETIC_MULTIHAZARD_BUNDLE.layers.map((layer) => ({
      ...layer,
      observedAt: '2020-01-01T00:00:00.000Z',
      confidence: 0.2,
      isSynthetic: false,
      truthStatus: 'observed' as const,
    })),
  };
  const readiness = assessMultihazardReadiness(stale, new Date('2026-12-07T12:00:00.000Z'));
  assert.equal(readiness.status, 'partial');
  assert.ok(readiness.warnings.some((warning) => /old/i.test(warning)));
  assert.ok(readiness.warnings.some((warning) => /confidence/i.test(warning)));
});

test('unknown refuge status remains usable for screening but warns reviewers', () => {
  const readiness = assessMultihazardReadiness({
    ...SYNTHETIC_MULTIHAZARD_BUNDLE,
    refugeSites: SYNTHETIC_REFUGE_SITES.map((site) => ({ ...site, operatingStatus: 'unknown' as const })),
  });
  assert.equal(readiness.capability.screening, true);
  assert.equal(readiness.capability.routeComparison, false);
  assert.ok(readiness.warnings.some((warning) => /unknown operating status/i.test(warning)));
});

test('source readiness warns when configured feeds have not been ingested', () => {
  const result = assessMultihazardSourceReadiness(getMultihazardSourceStatuses('phoenix'));
  assert.equal(result.errors.length, 0);
  assert.ok(result.warnings.some((warning) => /configured but has no observed/i.test(warning)));
  assert.ok(result.warnings.some((warning) => /unavailable/i.test(warning)));
  assert.ok(result.warnings.some((warning) => /operational approval/i.test(warning)));
});

test('source readiness attachment preserves screening but never grants operational use', () => {
  const readiness = assessMultihazardReadiness(SYNTHETIC_MULTIHAZARD_BUNDLE);
  const attached = attachMultihazardSourceReadiness(
    readiness,
    getMultihazardSourceStatuses('phoenix'),
  );
  assert.equal(attached.capability.screening, readiness.capability.screening);
  assert.equal(attached.capability.operationalUse, false);
  assert.equal(attached.status, 'partial');
});

test('source readiness enforces declared freshness windows from ingestion timestamps', () => {
  const source = getMultihazardSourceStatuses('phoenix')[0];
  const result = assessMultihazardSourceReadiness(
    [{
      ...source,
      status: 'connected',
      updatedAt: '2026-12-14T00:00:00.000Z',
      freshness: { ...source.freshness, maxAgeMinutes: 60 },
    }],
    new Date('2026-12-14T03:00:00.000Z'),
  );
  assert.ok(result.warnings.some((warning) => /exceeds its freshness policy/i.test(warning)));
});

test('source readiness blocks approvals without accountable reviewer and scope', () => {
  const source = getMultihazardSourceStatuses('phoenix')[0];
  const result = assessMultihazardSourceReadiness([{
    ...source,
    status: 'connected',
    updatedAt: '2026-12-14T02:00:00.000Z',
    operationalApproval: {
      approved: true,
      reviewer: 'unassigned',
      scope: 'none',
      reviewedAt: '2026-12-14T02:30:00.000Z',
    },
  }], new Date('2026-12-14T03:00:00.000Z'));
  assert.ok(result.errors.some((error) => /accountable reviewer and scope/i.test(error)));
});

test('readiness API exposes screening evidence without claiming operational readiness', async () => {
  const response = await createApiApp().request('/api/cities/phoenix/multihazard/readiness');
  assert.equal(response.status, 200);

  const body = await response.json() as {
    readiness: {
      status: string;
      capability: { screening: boolean; operationalUse: boolean };
      warnings: string[];
    };
  };

  assert.equal(body.readiness.capability.screening, true);
  assert.equal(body.readiness.capability.operationalUse, false);
  assert.equal(body.readiness.status, 'partial');
  assert.ok(body.readiness.warnings.some((warning) => /operational approval/i.test(warning)));
});
