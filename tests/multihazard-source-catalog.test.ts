import test from 'node:test';
import assert from 'node:assert/strict';
import { getMultihazardSourceStatuses } from '../src/server/data/multihazard-source-catalog.ts';

test('multihazard source catalog declares operational readiness metadata for every source', () => {
  const sources = getMultihazardSourceStatuses('phoenix');
  assert.equal(sources.length, 5);
  for (const source of sources) {
    assert.ok(source.owner.length > 0);
    assert.ok(source.freshness.cadence.length > 0);
    assert.ok(source.qualityChecks.length > 0);
    assert.ok(source.failureMode.length > 0);
    assert.ok(source.license.length > 0);
    assert.equal(source.operationalApproval.approved, false);
    assert.equal(source.operationalApproval.reviewer, 'unassigned');
  }
});

test('unconnected provider catalog entries remain explicit about their state', () => {
  const sources = getMultihazardSourceStatuses('phoenix');
  assert.equal(sources.filter((source) => source.status === 'configured').length, 3);
  assert.equal(sources.filter((source) => source.status === 'missing').length, 2);
  assert.ok(sources.every((source) => !source.updatedAt));
});
