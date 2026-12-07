import type { NeighborhoodTract, SimulationResult } from '../../shared/schemas/heat.ts';
import type { NeighborhoodCoolingBarData } from './D3CoolingBarChart.tsx';

export type SortOption = 'cooling-desc' | 'hvi-desc' | 'temp-desc' | 'alpha';
export type TierFilter = 'all' | 'critical' | 'elevated' | 'moderate' | 'nominal';

export function buildNeighborhoodCoolingData(
  tracts: NeighborhoodTract[],
  simulationResult: SimulationResult,
  canopyIncreasePct: number,
): NeighborhoodCoolingBarData[] {
  const resultMap = new Map(simulationResult.affectedTracts.map((item) => [item.tractId, item]));
  return tracts.map((tract) => {
    const sim = resultMap.get(tract.id);
    return {
      tractId: tract.id,
      name: tract.name,
      district: tract.district,
      baselineTempC: tract.landSurfaceTempC,
      projectedTempC: sim?.projectedTempC ?? tract.landSurfaceTempC,
      tempDropC: sim?.tempDropC ?? 0,
      baselineCanopyPct: tract.treeCanopyPct,
      projectedCanopyPct: Math.min(100, Number((tract.treeCanopyPct + canopyIncreasePct).toFixed(1))),
      heatVulnerabilityIndex: tract.heatVulnerabilityIndex,
      equityPriorityTier: tract.equityPriorityTier,
      population: tract.population,
    };
  });
}

export function filterAndSortNeighborhoodCoolingData(
  data: NeighborhoodCoolingBarData[],
  tierFilter: TierFilter,
  searchQuery: string,
  sortBy: SortOption,
): NeighborhoodCoolingBarData[] {
  const query = searchQuery.trim().toLowerCase();
  const filtered = data.filter((item) =>
    (tierFilter === 'all' || item.equityPriorityTier === tierFilter) &&
    (!query || item.name.toLowerCase().includes(query) || item.district.toLowerCase().includes(query)),
  );
  return [...filtered].sort((a, b) => {
    if (sortBy === 'cooling-desc') return b.tempDropC - a.tempDropC;
    if (sortBy === 'hvi-desc') return b.heatVulnerabilityIndex - a.heatVulnerabilityIndex;
    if (sortBy === 'temp-desc') return b.baselineTempC - a.baselineTempC;
    return a.name.localeCompare(b.name);
  });
}

export function meanProjectedCanopy(tracts: NeighborhoodTract[], canopyIncreasePct: number): number {
  if (!tracts.length) return 0;
  return Math.min(100, tracts.reduce((sum, tract) => sum + tract.treeCanopyPct + canopyIncreasePct, 0) / tracts.length);
}
