import { MultihazardBundleSchema, type MultihazardBundle, type MultihazardReadiness, type MultihazardSourceStatus } from '../../shared/schemas/multihazard.ts';

const HOUR_MS = 60 * 60 * 1000;

export function assessMultihazardSourceReadiness(
  sources: MultihazardSourceStatus[],
  now = new Date(),
): Pick<MultihazardReadiness, 'errors' | 'warnings'> {
  const errors: string[] = [];
  const warnings: string[] = [];
  for (const source of sources) {
    if (!source.owner.trim() || !source.freshness.cadence.trim() || source.qualityChecks.length === 0 || !source.failureMode.trim() || !source.license.trim()) {
      errors.push(`Source ${source.id} is missing operational readiness metadata.`);
    }
    if (source.status === 'missing') {
      warnings.push(`${source.label} is unavailable for ${source.category}; related outputs must remain explicitly limited.`);
    }
    if (source.status === 'configured' && !source.updatedAt) {
      warnings.push(`${source.label} is configured but has no observed ingestion timestamp.`);
    }
    if (source.updatedAt && source.freshness.maxAgeMinutes != null) {
      const ageMinutes = (now.getTime() - new Date(source.updatedAt).getTime()) / (60 * 1000);
      if (ageMinutes > source.freshness.maxAgeMinutes) {
        warnings.push(`${source.label} exceeds its freshness policy (${Math.round(ageMinutes)} minutes old; maximum ${source.freshness.maxAgeMinutes}).`);
      }
    }
    if (source.status === 'stale') {
      warnings.push(`${source.label} is stale as of ${now.toISOString()}; do not treat it as current.`);
    }
    if (source.status === 'synthetic' || source.truthStatus === 'synthetic_fixture') {
      warnings.push(`${source.label} is synthetic and not suitable for operational decisions.`);
    }
    const approval = source.operationalApproval;
    if (!approval.approved) {
      warnings.push(`${source.label} has no operational approval; use is limited to reviewed planning contexts.`);
    } else {
      if (approval.reviewer.trim().toLowerCase() === 'unassigned' || approval.scope.trim().toLowerCase() === 'none') {
        errors.push(`${source.label} is marked approved without an accountable reviewer and scope.`);
      }
      if (!approval.reviewedAt) {
        errors.push(`${source.label} is marked approved without a review timestamp.`);
      }
    }
  }
  return { errors, warnings };
}

export function attachMultihazardSourceReadiness(
  readiness: MultihazardReadiness,
  sources: MultihazardSourceStatus[],
  now = new Date(),
): MultihazardReadiness {
  const sourceReadiness = assessMultihazardSourceReadiness(sources, now);
  const errors = [...readiness.errors, ...sourceReadiness.errors];
  const warnings = [...readiness.warnings, ...sourceReadiness.warnings];
  return {
    ...readiness,
    status: errors.length ? 'blocked' : warnings.length ? 'partial' : readiness.status,
    capability: {
      ...readiness.capability,
      operationalUse: false,
    },
    errors,
    warnings,
  };
}

export function assessMultihazardReadiness(
  rawBundle: unknown,
  now = new Date(),
): MultihazardReadiness {
  const checkedAt = now.toISOString();
  const errors: string[] = [];
  const warnings: string[] = [];
  let bundle: MultihazardBundle;
  try {
    bundle = MultihazardBundleSchema.parse(rawBundle);
  } catch (error) {
    return {
      status: 'blocked',
      capability: { screening: false, routeComparison: false, operationalUse: false },
      errors: [`Bundle schema validation failed: ${error instanceof Error ? error.message : 'unknown error'}`],
      warnings: [],
      checkedAt,
    };
  }

  if (!bundle.layers.length) errors.push('At least one hazard layer is required.');
  if (!bundle.mobility.length) errors.push('A mobility network is required for route comparison.');
  if (!bundle.refugeSites.length) errors.push('At least one refuge site is required.');
  if (bundle.refugeSites.some((site) => site.availableCapacityPeople > site.capacityPeople)) {
    errors.push('Available refuge capacity cannot exceed total capacity.');
  }
  if (bundle.layers.some((layer) => layer.isSynthetic || layer.truthStatus === 'synthetic_fixture')) {
    warnings.push('One or more layers are synthetic fixtures. Results are not live emergency information.');
  }
  if (bundle.refugeSites.some((site) => site.operatingStatus === 'unknown')) {
    warnings.push('At least one refuge site has unknown operating status.');
  }
  const staleLayers = bundle.layers.filter((layer) => now.getTime() - new Date(layer.observedAt).getTime() > 24 * HOUR_MS);
  if (staleLayers.length) warnings.push(`${staleLayers.length} hazard layer(s) are more than 24 hours old.`);
  if (bundle.layers.some((layer) => layer.confidence < 0.5)) warnings.push('At least one hazard layer has confidence below 0.50.');

  const screening = errors.length === 0;
  const routeComparison = screening && bundle.mobility.length > 0 && bundle.refugeSites.some((site) => site.operatingStatus === 'open');
  return {
    status: errors.length ? 'blocked' : warnings.length ? 'partial' : 'ready',
    capability: { screening, routeComparison, operationalUse: false },
    errors,
    warnings,
    checkedAt,
  };
}
