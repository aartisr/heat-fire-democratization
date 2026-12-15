import { Search } from 'lucide-react';
import { formatDeltaTemp, formatPopulation, formatTemp, tierLabel, type TemperatureUnit } from '../../shared/lib/format.ts';
import type { NeighborhoodCoolingBarData } from './D3CoolingBarChart.tsx';

export function CoolingImpactLedger({
  rows,
  temperatureUnit,
  selectedTractId,
  searchQuery,
  onSearchChange,
  onSelectTract,
}: {
  rows: NeighborhoodCoolingBarData[];
  temperatureUnit: TemperatureUnit;
  selectedTractId?: string | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectTract: (tractId: string | null) => void;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 p-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Neighborhood Cooling Impact Ledger</h3>
          <p className="text-xs text-slate-500">Click any row to highlight its corresponding bar on the D3 chart</p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input type="text" placeholder="Search neighborhood or district..." value={searchQuery} onChange={(event) => onSearchChange(event.target.value)} className="h-8 w-full rounded-md border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none" />
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600"><tr>
            <th className="px-4 py-2.5 font-medium">Neighborhood</th><th className="px-4 py-2.5 font-medium">District</th><th className="px-4 py-2.5 text-right font-medium">Canopy Cover</th><th className="px-4 py-2.5 text-right font-medium">Baseline Temp</th><th className="px-4 py-2.5 text-right font-medium">Projected Temp</th><th className="px-4 py-2.5 text-right font-medium">Net Cooling Gain</th><th className="px-4 py-2.5 text-right font-medium">HVI Tier</th><th className="px-4 py-2.5 text-right font-medium">Residents</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => {
              const selected = row.tractId === selectedTractId;
              return <tr key={row.tractId} onClick={() => onSelectTract(selected ? null : row.tractId)} className={`cursor-pointer transition-colors ${selected ? 'bg-blue-50/80 font-medium' : 'hover:bg-slate-50'}`}>
                <td className="px-4 py-2.5 font-medium text-slate-900">{row.name}</td><td className="px-4 py-2.5 text-slate-600">{row.district}</td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{row.baselineCanopyPct.toFixed(1)}% → <span className="font-semibold text-teal-700">{row.projectedCanopyPct.toFixed(1)}%</span></td>
                <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatTemp(row.baselineTempC, temperatureUnit)}</td><td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">{formatTemp(row.projectedTempC, temperatureUnit)}</td><td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold text-teal-700">{formatDeltaTemp(-row.tempDropC, temperatureUnit)}</td>
                <td className="px-4 py-2.5 text-right font-medium"><span className={row.equityPriorityTier === 'critical' ? 'text-red-700' : row.equityPriorityTier === 'elevated' ? 'text-amber-700' : 'text-slate-600'}>{tierLabel(row.equityPriorityTier)} ({row.heatVulnerabilityIndex.toFixed(0)})</span></td><td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatPopulation(row.population)}</td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
