import type { NeighborhoodTract, SimulationResult } from '../../shared/schemas/heat.ts';
import type { NeighborhoodCoolingBarData } from './D3CoolingBarChart.tsx';
import { formatDeltaTemp, formatTemp, type TemperatureUnit } from '../../shared/lib/format.ts';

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

export function buildCoolingSimulationCsvExport(
  rows: NeighborhoodCoolingBarData[],
  cityId: string,
  canopyIncreasePct: number,
  temperatureUnit: TemperatureUnit,
): { content: string; filename: string; rowCount: number } {
  const headers = [
    'Tract ID', 'Neighborhood', 'District', 'Priority Tier',
    `Baseline Temp (°${temperatureUnit})`, `Projected Temp (°${temperatureUnit})`,
    `Cooling Drop (°${temperatureUnit})`, 'Baseline Canopy (%)',
    'Simulated Canopy (%)', 'HVI Score', 'Population',
  ];
  const rowsForCsv = rows.map((row) => [
    row.tractId,
    `"${row.name}"`,
    `"${row.district}"`,
    row.equityPriorityTier,
    formatTemp(row.baselineTempC, temperatureUnit).replace('°C', '').replace('°F', ''),
    formatTemp(row.projectedTempC, temperatureUnit).replace('°C', '').replace('°F', ''),
    formatDeltaTemp(-row.tempDropC, temperatureUnit).replace('°C', '').replace('°F', ''),
    row.baselineCanopyPct.toFixed(1),
    row.projectedCanopyPct.toFixed(1),
    row.heatVulnerabilityIndex.toFixed(1),
    row.population,
  ]);
  return {
    content: 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rowsForCsv.map((row) => row.join(','))].join('\n'),
    filename: `${cityId}_canopy_cooling_simulation_${canopyIncreasePct}pct.csv`,
    rowCount: rows.length,
  };
}
