import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export function selectThermalWisps(
  tracts: NeighborhoodTract[],
  baselineMeanTempC: number,
  thresholdC = 1.5,
  limit = 6,
): NeighborhoodTract[] {
  return tracts
    .filter((tract) => tract.landSurfaceTempC - baselineMeanTempC >= thresholdC)
    .slice()
    .sort((a, b) => b.landSurfaceTempC - a.landSurfaceTempC)
    .slice(0, limit);
}
