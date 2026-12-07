import { LoaderCircle, RotateCcw } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { CoolingInterventionEngine } from '../../core/domain/cooling-simulator.ts';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { useSimulationMutation } from '../../entities/tract/api/use-city-queries.ts';
import {
  formatCurrency,
  formatDeltaTemp,
  formatPopulation,
  formatTemp,
} from '../../shared/lib/format.ts';
import type {
  CityProfile,
  NeighborhoodTract,
  SimulationResult,
} from '../../shared/schemas/heat.ts';
import { AppSelect, AppSlider } from '../../shared/ui/primitives.tsx';

const PRESETS = [
  {
    id: 'canopy-equity',
    label: 'Canopy Surge',
    params: {
      canopyIncreasePct: 22,
      coolRoofAdoptionPct: 25,
      reflectivePavementPct: 15,
      newCoolingCenters: 4,
    },
  },
  {
    id: 'cool-corridors',
    label: 'Cool Corridors',
    params: {
      canopyIncreasePct: 10,
      coolRoofAdoptionPct: 65,
      reflectivePavementPct: 48,
      newCoolingCenters: 3,
    },
  },
  {
    id: 'balanced',
    label: 'Balanced Civic',
    params: {
      canopyIncreasePct: 14,
      coolRoofAdoptionPct: 40,
      reflectivePavementPct: 28,
      newCoolingCenters: 3,
    },
  },
];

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

  // Instant pure domain preview
  const instantResult = useMemo(() => {
    return domainEngine.simulate(city, tracts, {
      cityId: city.id,
      ...simulationParams,
    });
  }, [city, tracts, simulationParams]);

  // Debounced server confirmation via Hono RPC
  useEffect(() => {
    const timer = setTimeout(() => {
      simMutation.mutate({
        cityId: city.id,
        ...simulationParams,
      });
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [city.id, simulationParams]);

  const activeResult =
    simMutation.data && simMutation.data.cityId === city.id
      ? simMutation.data
      : instantResult;

  useEffect(() => {
    onResultChange?.(activeResult);
  }, [activeResult, onResultChange]);

  const scopeOptions = useMemo(() => {
    return [
      { value: '__all__', label: `All ${city.name} Tracts (${tracts.length})` },
      ...tracts.map((t) => ({
        value: t.id,
        label: `${t.name} (HVI ${t.heatVulnerabilityIndex})`,
      })),
    ];
  }, [city.name, tracts]);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">
              Cooling Intervention Parameters
            </h2>
            {simMutation.isPending && (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700"
                role="status"
                aria-live="polite"
              >
                <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
                Updating model…
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            Model evapotranspiration, surface albedo, and cooling access across
            neighborhoods.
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
        <label className="block text-xs font-medium text-slate-700">
          Target Scope
        </label>
        <AppSelect
          ariaLabel="Target simulation scope"
          value={simulationParams.tractId ?? '__all__'}
          onValueChange={(val) =>
            updateSimulationParams({ tractId: val === '__all__' ? null : val })
          }
          options={scopeOptions}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PRESETS.map((preset) => (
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
        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">
              Tree Canopy Expansion
            </span>
            <span className="font-mono tabular-nums font-semibold text-teal-700">
              +{simulationParams.canopyIncreasePct}%
            </span>
          </div>
          <AppSlider
            ariaLabel="Tree canopy expansion percentage"
            value={simulationParams.canopyIncreasePct}
            min={0}
            max={30}
            step={1}
            onValueChange={(val) =>
              updateSimulationParams({ canopyIncreasePct: val })
            }
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">
              Cool Roof Retrofit Adoption
            </span>
            <span className="font-mono tabular-nums font-semibold text-blue-700">
              {simulationParams.coolRoofAdoptionPct}%
            </span>
          </div>
          <AppSlider
            ariaLabel="Cool roof retrofit adoption percentage"
            value={simulationParams.coolRoofAdoptionPct}
            min={0}
            max={80}
            step={5}
            onValueChange={(val) =>
              updateSimulationParams({ coolRoofAdoptionPct: val })
            }
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">
              Reflective Pavement Coating
            </span>
            <span className="font-mono tabular-nums font-semibold text-blue-700">
              {simulationParams.reflectivePavementPct}%
            </span>
          </div>
          <AppSlider
            ariaLabel="Reflective pavement coverage percentage"
            value={simulationParams.reflectivePavementPct}
            min={0}
            max={60}
            step={5}
            onValueChange={(val) =>
              updateSimulationParams({ reflectivePavementPct: val })
            }
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">
              New Resilience Cooling Centers
            </span>
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              +{simulationParams.newCoolingCenters} sites
            </span>
          </div>
          <AppSlider
            ariaLabel="New cooling centers count"
            value={simulationParams.newCoolingCenters}
            min={0}
            max={15}
            step={1}
            onValueChange={(val) =>
              updateSimulationParams({ newCoolingCenters: val })
            }
          />
        </div>
      </div>

      <div className="border-t border-slate-200 pt-5">
        <div className="text-xs text-slate-500">
          Projected Scenario · {activeResult.scopeLabel}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-4">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-600">Surface Temp Delta</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-teal-700">
              {formatDeltaTemp(-activeResult.projectedTempDropC, temperatureUnit)}
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
              {formatTemp(activeResult.baselineTempC, temperatureUnit)} to{' '}
              {formatTemp(activeResult.projectedTempC, temperatureUnit)}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="text-xs text-slate-600">Vulnerability Drop</div>
            <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-blue-700">
              -{activeResult.hviReductionPoints.toFixed(1)} HVI
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
              {activeResult.baselineHvi.toFixed(1)} to{' '}
              {activeResult.projectedHvi.toFixed(1)}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-3">
            <div className="text-xs text-slate-600">Estimated Capital Outlay</div>
            <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
              {formatCurrency(activeResult.estimatedCostUsd)}
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
              {formatCurrency(activeResult.costPerResidentUsd)} / resident
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-white p-3">
            <div className="text-xs text-slate-600">Annual Energy Saved</div>
            <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
              {formatPopulation(activeResult.annualEnergySavingsMwh)} MWh
            </div>
            <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
              Payback ~{activeResult.paybackYears} yrs
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-xs text-slate-600">
          <div className="flex items-center justify-between">
            <span>Canopy evapotranspiration cooling</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatDeltaTemp(
                -activeResult.breakdown.canopyCoolingC,
                temperatureUnit,
              )}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Cool roof radiative reflection</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatDeltaTemp(
                -activeResult.breakdown.coolRoofCoolingC,
                temperatureUnit,
              )}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Reflective pavement cooling</span>
            <span className="font-mono tabular-nums text-slate-900">
              {formatDeltaTemp(
                -activeResult.breakdown.reflectivePavementCoolingC,
                temperatureUnit,
              )}
            </span>
          </div>
          <div className="flex items-center justify-between border-t border-slate-100 pt-2">
            <span>Priority residents reached</span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {formatPopulation(activeResult.vulnerableResidentsReached)}
            </span>
          </div>
        </div>

        <div className="mt-5 rounded-md border border-orange-200 bg-orange-50 p-3">
          <div className="text-xs font-semibold text-orange-950">Heat–fire resilience lens</div>
          <p className="mt-1 text-[11px] leading-5 text-orange-900/80">
            A transparent graph proxy identifies where heat stress and weak cooling connectivity overlap.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
            <div><div className="text-orange-900/70">Cooling access</div><div className="font-mono text-sm font-semibold text-orange-950">{Math.round(activeResult.resilience.meanCoolingAccess * 100)}%</div></div>
            <div><div className="text-orange-900/70">Sink reliability</div><div className="font-mono text-sm font-semibold text-orange-950">{Math.round(activeResult.resilience.sinkReliability * 100)}%</div></div>
            <div><div className="text-orange-900/70">Connectivity λ₂</div><div className="font-mono text-sm font-semibold text-orange-950">{activeResult.resilience.algebraicConnectivity.toFixed(3)}</div></div>
            <div><div className="text-orange-900/70">Bottleneck φ</div><div className="font-mono text-sm font-semibold text-orange-950">{activeResult.resilience.bottleneckConductance.toFixed(3)}</div></div>
          </div>
          <div className="mt-2 border-t border-orange-200 pt-2 text-[10px] text-orange-900/70">64 seeded trials · 95% reliability interval · planning proxy</div>
        </div>
      </div>
    </div>
  );
}
