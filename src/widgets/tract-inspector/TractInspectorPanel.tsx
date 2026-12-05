import { useNavigate } from '@tanstack/react-router';
import { ArrowRight, X } from 'lucide-react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import {
  formatCurrency,
  formatDeltaTemp,
  formatPopulation,
  formatTemp,
  tierLabel,
  tierTextClass,
} from '../../shared/lib/format.ts';
import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export function TractInspectorPanel({
  tract,
}: {
  tract: NeighborhoodTract | null;
}) {
  const navigate = useNavigate();
  const selectTract = useAtlasStore((s) => s.selectTract);
  const updateSimulationParams = useAtlasStore((s) => s.updateSimulationParams);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);

  if (!tract) {
    return (
      <div className="text-xs leading-relaxed text-slate-500">
        Click any tract polygon on the map or choose a neighborhood below to
        inspect surface temperature, tree canopy equity, and cooling access.
      </div>
    );
  }

  const handleSimulateHere = () => {
    updateSimulationParams({ tractId: tract.id });
    void navigate({ to: '/simulator' });
  };

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{tract.name}</h3>
          <div className="mt-0.5 text-xs text-slate-500">
            {tract.district} · FIPS {tract.fipsCode}
          </div>
        </div>
        <button
          type="button"
          onClick={() => selectTract(null)}
          aria-label="Clear tract selection"
          className="cursor-pointer rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between text-xs">
        <span className={tierTextClass(tract.equityPriorityTier)}>
          {tierLabel(tract.equityPriorityTier)}
        </span>
        <span className="font-mono tabular-nums font-semibold text-slate-900">
          HVI {tract.heatVulnerabilityIndex.toFixed(1)} / 100
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 border-y border-slate-200 py-3 text-xs">
        <div>
          <div className="text-slate-500">Land Surface Temp</div>
          <div className="mt-0.5 font-mono tabular-nums font-semibold text-slate-900">
            {formatTemp(tract.landSurfaceTempC, temperatureUnit)}
            <span className="ml-1.5 text-[11px] font-normal text-slate-500">
              ({formatDeltaTemp(tract.ambientDeltaC, temperatureUnit)})
            </span>
          </div>
        </div>
        <div>
          <div className="text-slate-500">Tree Canopy Cover</div>
          <div className="mt-0.5 font-mono tabular-nums font-semibold text-teal-700">
            {tract.treeCanopyPct.toFixed(1)}%
          </div>
        </div>
        <div>
          <div className="text-slate-500">Impervious Cover</div>
          <div className="mt-0.5 font-mono tabular-nums text-slate-900">
            {tract.imperviousSurfacePct.toFixed(0)}%
          </div>
        </div>
        <div>
          <div className="text-slate-500">Median Income</div>
          <div className="mt-0.5 font-mono tabular-nums text-slate-900">
            {formatCurrency(tract.medianIncomeUsd)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Population</div>
          <div className="mt-0.5 font-mono tabular-nums text-slate-900">
            {formatPopulation(tract.population)}
          </div>
        </div>
        <div>
          <div className="text-slate-500">Cooling Centers</div>
          <div className="mt-0.5 font-mono tabular-nums text-slate-900">
            {tract.coolingCenterCount} active
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={handleSimulateHere}
        className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        <span>Simulate Cooling Here</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
