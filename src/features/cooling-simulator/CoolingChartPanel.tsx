import type { TemperatureUnit } from '../../shared/lib/format.ts';
import type { SortOption, TierFilter } from './dashboard-model.ts';
import { D3CoolingBarChart, type NeighborhoodCoolingBarData } from './D3CoolingBarChart.tsx';
import { CoolingChartControls } from './CoolingChartControls.tsx';

export function CoolingChartPanel({ rows, chartCount, cityMeanDropC, temperatureUnit, selectedTractId, comparisonMode, sortBy, tierFilter, onComparisonModeChange, onSortChange, onTierFilterChange, onSelectTract }: {
  rows: NeighborhoodCoolingBarData[]; chartCount: number; cityMeanDropC: number; temperatureUnit: TemperatureUnit; selectedTractId?: string | null; comparisonMode: boolean; sortBy: SortOption; tierFilter: TierFilter; onComparisonModeChange: (value: boolean) => void; onSortChange: (value: SortOption) => void; onTierFilterChange: (value: TierFilter) => void; onSelectTract: (tractId: string) => void;
}) {
  return <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 pb-4">
      <div><h2 className="text-base font-semibold text-slate-900">Simulated Temperature Reduction by Neighborhood</h2><p className="text-xs text-slate-500">Dynamic D3 bar chart mapping evapotranspiration and shade cooling across all {rows.length} tracts</p></div>
      <CoolingChartControls comparisonMode={comparisonMode} onComparisonModeChange={onComparisonModeChange} sortBy={sortBy} onSortChange={onSortChange} tierFilter={tierFilter} onTierFilterChange={onTierFilterChange} chartCount={chartCount} />
    </div>
    <div className="mt-4 min-h-[380px]">{rows.length > 0 ? <D3CoolingBarChart data={rows} cityMeanDropC={cityMeanDropC} temperatureUnit={temperatureUnit} selectedTractId={selectedTractId} onSelectTract={onSelectTract} height={380} comparisonMode={comparisonMode} /> : <div className="flex h-64 items-center justify-center text-xs text-slate-500">No neighborhoods matching the selected filters.</div>}</div>
  </div>;
}
