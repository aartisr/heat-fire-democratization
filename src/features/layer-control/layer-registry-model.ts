import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export function rankPriorityTracts(
  tracts: NeighborhoodTract[],
  minimumHvi: number,
): NeighborhoodTract[] {
  return [...tracts]
    .filter((tract) => tract.heatVulnerabilityIndex >= minimumHvi)
    .sort((a, b) => b.heatVulnerabilityIndex - a.heatVulnerabilityIndex);
}
