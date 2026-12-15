import { ArrowUpDown, Filter } from 'lucide-react';
import type { SortOption, TierFilter } from './dashboard-model.ts';

export function CoolingChartControls({
  comparisonMode,
  onComparisonModeChange,
  sortBy,
  onSortChange,
  tierFilter,
  onTierFilterChange,
  chartCount,
}: {
  comparisonMode: boolean;
  onComparisonModeChange: (value: boolean) => void;
  sortBy: SortOption;
  onSortChange: (value: SortOption) => void;
  tierFilter: TierFilter;
  onTierFilterChange: (value: TierFilter) => void;
  chartCount: number;
}) {
  const tiers: { id: TierFilter; label: string }[] = [
    { id: 'all', label: `All (${chartCount})` },
    { id: 'critical', label: 'Critical' },
    { id: 'elevated', label: 'Elevated' },
    { id: 'moderate', label: 'Moderate' },
    { id: 'nominal', label: 'Nominal' },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium">
          <button type="button" onClick={() => onComparisonModeChange(false)} className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 transition-colors ${!comparisonMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Cooling Drop (ΔT)</button>
          <button type="button" onClick={() => onComparisonModeChange(true)} className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2.5 py-1 transition-colors ${comparisonMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Before vs After</button>
        </div>
        <div className="flex items-center gap-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
          <select aria-label="Sort neighborhood bars" value={sortBy} onChange={(event) => onSortChange(event.target.value as SortOption)} className="h-8 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus-visible:outline-2 focus-visible:outline-blue-700">
            <option value="cooling-desc">Highest Cooling Gain</option><option value="hvi-desc">Highest Vulnerability (HVI)</option><option value="temp-desc">Highest Baseline Temp</option><option value="alpha">Alphabetical Name</option>
          </select>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-1.5"><Filter className="h-3.5 w-3.5 text-slate-500" /><span className="text-slate-600">Filter Tier:</span>
          {tiers.map((tier) => <button key={tier.id} type="button" onClick={() => onTierFilterChange(tier.id)} className={`cursor-pointer whitespace-nowrap shrink-0 rounded px-2 py-0.5 text-xs transition-colors ${tierFilter === tier.id ? 'bg-slate-900 text-white font-medium' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}>{tier.label}</button>)}
        </div>
        {!comparisonMode ? (
          <div className="flex items-center gap-3"><LegendSwatch color="bg-teal-600" label="Standard Cooling" /><LegendSwatch color="bg-emerald-800" label="Critical Priority Tract" /><span className="flex items-center gap-1.5 text-slate-600"><span className="h-0.5 w-4 border-t-2 border-dashed border-slate-900" />City Mean Benchmark</span></div>
        ) : (
          <div className="flex items-center gap-3"><LegendSwatch color="bg-orange-600" label="Baseline Surface Temp" /><LegendSwatch color="bg-teal-600" label="Projected Post-Canopy Temp" /></div>
        )}
      </div>
    </>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return <span className="flex items-center gap-1.5 text-slate-600"><span className={`h-2.5 w-2.5 rounded-sm ${color}`} />{label}</span>;
}
