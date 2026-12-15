import { LoaderCircle, RotateCcw } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { CoolingInterventionEngine } from '../../core/domain/cooling-simulator.ts';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { useSimulationMutation } from '../../entities/tract/api/use-city-queries.ts';
import type { CityProfile, NeighborhoodTract, SimulationResult } from '../../shared/schemas/heat.ts';
import { AppSelect } from '../../shared/ui/primitives.tsx';
import { buildCoolingScopeOptions, COOLING_PRESETS, selectActiveCoolingResult } from './cooling-simulator-workbench-model.ts';
import { CoolingParameterSlider } from './CoolingParameterSlider.tsx';
import { CoolingResultSummary } from './CoolingResultSummary.tsx';

const domainEngine = new CoolingInterventionEngine();

export function CoolingSimulatorWorkbench({
  city,
  tracts,
  onResultChange,
}: {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  onResultChange?: (result: SimulationResult) => void;
}) {
  const simulationParams = useAtlasStore((s) => s.simulationParams);
  const updateSimulationParams = useAtlasStore((s) => s.updateSimulationParams);
  const resetSimulationParams = useAtlasStore((s) => s.resetSimulationParams);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const simMutation = useSimulationMutation();

  const instantResult = useMemo(
    () => domainEngine.simulate(city, tracts, { cityId: city.id, ...simulationParams }),
    [city, tracts, simulationParams],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      simMutation.mutate({ cityId: city.id, ...simulationParams });
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city.id, simulationParams]);

  const activeResult = selectActiveCoolingResult(simMutation.data, city.id, instantResult);

  useEffect(() => {
    onResultChange?.(activeResult);
  }, [activeResult, onResultChange]);

  const scopeOptions = useMemo(
    () => buildCoolingScopeOptions(city, tracts),
    [city, tracts],
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">Cooling Intervention Parameters</h2>
            {simMutation.isPending && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700" role="status" aria-live="polite">
                <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
                Updating model…
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Model evapotranspiration, surface albedo, and cooling access across neighborhoods.
          </p>
        </div>
        <button
          type="button"
          onClick={resetSimulationParams}
          className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset</span>
        </button>
      </div>

      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-700">Target Scope</label>
        <AppSelect
          ariaLabel="Target simulation scope"
          value={simulationParams.tractId ?? '__all__'}
          onValueChange={(value) => updateSimulationParams({ tractId: value === '__all__' ? null : value })}
          options={scopeOptions}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {COOLING_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => updateSimulationParams(preset.params)}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="space-y-5 border-t border-slate-200 pt-5">
        <CoolingParameterSlider label="Tree Canopy Expansion" ariaLabel="Tree canopy expansion percentage" value={simulationParams.canopyIncreasePct} min={0} max={30} step={1} valueClassName="text-teal-700" valuePrefix="+" onValueChange={(value) => updateSimulationParams({ canopyIncreasePct: value })} />
        <CoolingParameterSlider label="Cool Roof Retrofit Adoption" ariaLabel="Cool roof retrofit adoption percentage" value={simulationParams.coolRoofAdoptionPct} min={0} max={80} step={5} onValueChange={(value) => updateSimulationParams({ coolRoofAdoptionPct: value })} />
        <CoolingParameterSlider label="Reflective Pavement Coating" ariaLabel="Reflective pavement coverage percentage" value={simulationParams.reflectivePavementPct} min={0} max={60} step={5} onValueChange={(value) => updateSimulationParams({ reflectivePavementPct: value })} />
        <CoolingParameterSlider label="New Resilience Cooling Centers" ariaLabel="New cooling centers count" value={simulationParams.newCoolingCenters} min={0} max={15} step={1} valueClassName="text-slate-900" valuePrefix="+" valueSuffix=" sites" onValueChange={(value) => updateSimulationParams({ newCoolingCenters: value })} />
      </div>

      <CoolingResultSummary result={activeResult} temperatureUnit={temperatureUnit} />
    </div>
  );
}
