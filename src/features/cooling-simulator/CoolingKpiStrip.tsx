import { Flame, Sparkles, ThermometerSnowflake, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatCurrency, formatDeltaTemp, formatPopulation, formatTemp } from '../../shared/lib/format.ts';
import type { SimulationResult } from '../../shared/schemas/heat.ts';

export function CoolingKpiStrip({
  result,
  temperatureUnit,
  peakTract,
}: {
  result: SimulationResult;
  temperatureUnit: 'C' | 'F';
  peakTract: { name: string; tempDropC: number } | null;
}) {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <Kpi icon={<ThermometerSnowflake className="h-3.5 w-3.5 text-teal-700" />} label="City Mean Temp Drop" value={formatDeltaTemp(-result.projectedTempDropC, temperatureUnit)} tone="text-teal-700">
        {formatTemp(result.baselineTempC, temperatureUnit)} → {formatTemp(result.projectedTempC, temperatureUnit)}
      </Kpi>
      <Kpi icon={<Flame className="h-3.5 w-3.5 text-amber-700" />} label="Peak Neighborhood Drop" value={peakTract ? formatDeltaTemp(-peakTract.tempDropC, temperatureUnit) : '-0.0°'} tone="text-emerald-700">
        {peakTract?.name ?? 'All tracts'}
      </Kpi>
      <Kpi icon={<Users className="h-3.5 w-3.5 text-blue-700" />} label="Priority Residents Benefited" value={formatPopulation(result.vulnerableResidentsReached)}>
        In Critical &amp; Elevated tracts
      </Kpi>
      <Kpi icon={<Sparkles className="h-3.5 w-3.5 text-teal-700" />} label="Est. Energy Saved" value={`${formatPopulation(result.annualEnergySavingsMwh)} MWh`}>
        ~{formatCurrency(result.annualEnergySavingsMwh * 165)}/yr savings
      </Kpi>
    </div>
  );
}

function Kpi({
  icon,
  label,
  value,
  tone = 'text-slate-900',
  children,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone?: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-1.5 text-xs text-slate-500">{icon}<span>{label}</span></div>
      <div className={`mt-1 text-2xl font-bold font-mono tabular-nums ${tone}`}>{value}</div>
      <div className="mt-0.5 truncate text-[11px] font-mono tabular-nums text-slate-500">{children}</div>
    </div>
  );
}
