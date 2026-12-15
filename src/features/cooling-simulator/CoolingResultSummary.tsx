import {
  formatCurrency,
  formatDeltaTemp,
  formatPopulation,
  formatTemp,
  type TemperatureUnit,
} from '../../shared/lib/format.ts';
import type { SimulationResult } from '../../shared/schemas/heat.ts';

export function CoolingResultSummary({
  result,
  temperatureUnit,
}: {
  result: SimulationResult;
  temperatureUnit: TemperatureUnit;
}) {
  return (
    <div className="border-t border-slate-200 pt-5">
      <div className="text-xs text-slate-500">Projected Scenario · {result.scopeLabel}</div>
      <div className="mt-3 grid grid-cols-2 gap-4">
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs text-slate-600">Surface Temp Delta</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-teal-700">
            {formatDeltaTemp(-result.projectedTempDropC, temperatureUnit)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
            {formatTemp(result.baselineTempC, temperatureUnit)} to{' '}
            {formatTemp(result.projectedTempC, temperatureUnit)}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
          <div className="text-xs text-slate-600">Vulnerability Drop</div>
          <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
            -{result.hviReductionPoints.toFixed(1)} HVI
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
            {result.baselineHvi.toFixed(1)} to {result.projectedHvi.toFixed(1)}
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-600">Estimated Capital Outlay</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(result.estimatedCostUsd)}
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
            {formatCurrency(result.costPerResidentUsd)} / resident
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-600">Annual Energy Saved</div>
          <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
            {formatPopulation(result.annualEnergySavingsMwh)} MWh
          </div>
          <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
            Payback ~{result.paybackYears} yrs
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-2 text-xs text-slate-600">
        <CoolingBreakdownRow
          label="Canopy evapotranspiration cooling"
          value={formatDeltaTemp(-result.breakdown.canopyCoolingC, temperatureUnit)}
        />
        <CoolingBreakdownRow
          label="Cool roof radiative reflection"
          value={formatDeltaTemp(-result.breakdown.coolRoofCoolingC, temperatureUnit)}
        />
        <CoolingBreakdownRow
          label="Reflective pavement cooling"
          value={formatDeltaTemp(-result.breakdown.reflectivePavementCoolingC, temperatureUnit)}
        />
        <CoolingBreakdownRow
          label="Priority residents reached"
          value={formatPopulation(result.vulnerableResidentsReached)}
          emphasized
        />
      </div>

      <div className="mt-5 rounded-md border border-orange-200 bg-orange-50 p-3">
        <div className="text-xs font-semibold text-orange-950">Heat–fire resilience lens</div>
        <p className="mt-1 text-[11px] leading-5 text-orange-900/80">
          A transparent graph proxy identifies where heat stress and weak cooling connectivity overlap.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
          <ResilienceMetric label="Cooling access" value={`${Math.round(result.resilience.meanCoolingAccess * 100)}%`} />
          <ResilienceMetric label="Sink reliability" value={`${Math.round(result.resilience.sinkReliability * 100)}%`} />
          <ResilienceMetric label="Connectivity λ₂" value={result.resilience.algebraicConnectivity.toFixed(3)} />
          <ResilienceMetric label="Bottleneck φ" value={result.resilience.bottleneckConductance.toFixed(3)} />
        </div>
        <div className="mt-2 border-t border-orange-200 pt-2 text-[10px] text-orange-900/70">
          64 seeded trials · 95% reliability interval · planning proxy
        </div>
      </div>
    </div>
  );
}

function CoolingBreakdownRow({
  label,
  value,
  emphasized = false,
}: {
  label: string;
  value: string;
  emphasized?: boolean;
}) {
  return (
    <div className={`flex items-center justify-between ${emphasized ? 'border-t border-slate-100 pt-2' : ''}`}>
      <span>{label}</span>
      <span className={`font-mono tabular-nums ${emphasized ? 'font-medium' : ''} text-slate-900`}>
        {value}
      </span>
    </div>
  );
}

function ResilienceMetric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-orange-900/70">{label}</div>
      <div className="font-mono text-sm font-semibold text-orange-950">{value}</div>
    </div>
  );
}
