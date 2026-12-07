import { MultihazardBundleSchema, type MultihazardBundle, type MultihazardReadiness } from '../../shared/schemas/multihazard.ts';

const HOUR_MS = 60 * 60 * 1000;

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
