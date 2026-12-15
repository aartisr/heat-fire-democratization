import { formatDeltaTemp, formatPopulation, formatTemp, tierLabel, type TemperatureUnit } from '../../shared/lib/format.ts';
import type { NeighborhoodCoolingBarData } from './cooling-chart-model.ts';

export function CoolingChartTooltip({ item, x, y, maxLeft, temperatureUnit, comparisonMode = false }: { item: NeighborhoodCoolingBarData; x: number; y: number; maxLeft: number; temperatureUnit: TemperatureUnit; comparisonMode?: boolean }) {
  return (
    <div className="pointer-events-none absolute z-30 w-64 rounded-lg border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur-xs" style={{ left: Math.min(x + 12, maxLeft), top: Math.max(8, y - 120) }}>
      <div className="flex items-start justify-between gap-2"><div><div className="text-xs font-semibold leading-tight text-slate-900">{item.name}</div><div className="text-[11px] text-slate-500">{item.district} · {tierLabel(item.equityPriorityTier)}</div></div><div className="text-right"><span className="font-mono tabular-nums text-xs font-semibold text-teal-700">{formatDeltaTemp(-item.tempDropC, temperatureUnit)}</span><div className="text-[10px] text-slate-400">cooling</div></div></div>
      <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 text-[11px]"><div><div className="text-slate-500">Surface Temp</div><div className="font-mono tabular-nums font-medium text-slate-800">{formatTemp(item.baselineTempC, temperatureUnit)} → <span className="font-semibold text-teal-700">{formatTemp(item.projectedTempC, temperatureUnit)}</span></div></div><div><div className="text-slate-500">Canopy Cover</div><div className="font-mono tabular-nums font-medium text-slate-800">{item.baselineCanopyPct.toFixed(1)}% → <span className="font-semibold text-teal-700">{item.projectedCanopyPct.toFixed(1)}%</span></div></div><div><div className="text-slate-500">Vulnerability</div><div className="font-mono tabular-nums text-slate-700">HVI {item.heatVulnerabilityIndex.toFixed(1)}</div></div><div><div className="text-slate-500">Population</div><div className="font-mono tabular-nums text-slate-700">{formatPopulation(item.population)}</div></div></div>
      {comparisonMode && <div className="mt-2 text-[10px] text-slate-500">Comparison view shows baseline versus projected surface temperature.</div>}
    </div>
  );
}
