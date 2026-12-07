import { BarChart3, Map as MapIcon, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useCartographyQuery,
  useCitiesQuery,
  useReportsQuery,
  useSensorsQuery,
  useTractsQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import { CoolingInterventionDashboard } from '../features/cooling-simulator/CoolingInterventionDashboard.tsx';
import { CoolingSimulatorWorkbench } from '../features/cooling-simulator/CoolingSimulatorWorkbench.tsx';
import { formatDeltaTemp, formatTemp } from '../shared/lib/format.ts';
import type { SimulationResult } from '../shared/schemas/heat.ts';
import { UrbanHeatMap } from '../widgets/map-viewport/UrbanHeatMap.tsx';
import { MultihazardScenarioLab } from '../features/multihazard/MultihazardScenarioLab.tsx';

type SimulatorViewMode = 'dashboard' | 'map';
type SimulatorMode = 'cooling' | 'multihazard';

export function SimulatorPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const [viewMode, setViewMode] = useState<SimulatorViewMode>('dashboard');
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [simulatorMode, setSimulatorMode] = useState<SimulatorMode>('cooling');

  const { data: cities = [] } = useCitiesQuery();
  const { data: tracts = [] } = useTractsQuery(activeCityId);
  const { data: sensors = [] } = useSensorsQuery(activeCityId);
  const { data: reports = [] } = useReportsQuery(activeCityId);
  const { data: cartography = [] } = useCartographyQuery(activeCityId);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? cities[0],
    [cities, activeCityId],
  );

  const projectedTempByTractId = useMemo(() => {
    const map = new Map<string, number>();
    if (!simResult) return map;
    for (const item of simResult.affectedTracts) {
      map.set(item.tractId, item.projectedTempC);
    }
    return map;
  }, [simResult]);

  const viewSwitcher = (
    <div
      role="group"
      aria-label="Simulator view mode"
      className="flex w-full items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5 sm:w-auto"
    >
      <button
        type="button"
        onClick={() => setViewMode('dashboard')}
        className={`inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 truncate rounded px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-700 sm:flex-none sm:px-2.5 ${
          viewMode === 'dashboard'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <BarChart3 className="h-3.5 w-3.5" />
        <span>Cooling Dashboard</span>
      </button>
      <button
        type="button"
        onClick={() => setViewMode('map')}
        className={`inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 truncate rounded px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-700 sm:flex-none sm:px-2.5 ${
          viewMode === 'map'
            ? 'bg-white text-slate-900 shadow-xs'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        <MapIcon className="h-3.5 w-3.5" />
        <span>3D Thermal Map</span>
      </button>
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col bg-slate-50 md:min-h-[calc(100dvh-3.5rem)]">
      <CityToolbar
        cities={cities}
        showExtrusionToggle={viewMode === 'map'}
        rightActions={viewSwitcher}
      />

      <div className="mx-auto w-full max-w-[1440px] flex-1 p-3 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-2">
          <div className="text-xs font-medium text-slate-600">Simulation workspace</div>
          <div className="flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Simulation workspace mode">
            <button type="button" onClick={() => setSimulatorMode('cooling')} className={`cursor-pointer rounded px-3 py-1.5 text-xs font-medium ${simulatorMode === 'cooling' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'}`}>Cooling interventions</button>
            <button type="button" onClick={() => setSimulatorMode('multihazard')} className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium ${simulatorMode === 'multihazard' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'}`}><ShieldAlert className="h-3.5 w-3.5" /> Scenario Lab</button>
          </div>
        </div>
        {simulatorMode === 'multihazard' ? <MultihazardScenarioLab /> : null}
        {simulatorMode === 'multihazard' ? null : (
        viewMode === 'dashboard' ? (
          activeCity && tracts.length > 0 ? (
            <CoolingInterventionDashboard
              city={activeCity}
              tracts={tracts}
              onResultChange={setSimResult}
            />
          ) : (
            <div className="space-y-4">
              <div className="h-8 w-64 animate-pulse rounded bg-slate-200" />
              <div className="h-44 animate-pulse rounded bg-slate-200" />
              <div className="h-96 animate-pulse rounded bg-slate-200" />
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-6 lg:col-span-5">
              {activeCity && tracts.length > 0 ? (
                <CoolingSimulatorWorkbench
                  city={activeCity}
                  tracts={tracts}
                  onResultChange={setSimResult}
                />
              ) : (
                <div className="space-y-4">
                  <div className="h-6 w-48 animate-pulse rounded bg-slate-100" />
                  <div className="h-48 animate-pulse rounded bg-slate-100" />
                </div>
              )}
            </section>

            <section className="flex flex-col gap-6 lg:col-span-7">
              <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Projected Post-Intervention Thermal Map
                    </h2>
                    <p className="text-xs text-slate-500">
                      WebGL surface colors update live as cooling parameters change
                    </p>
                  </div>
                  {simResult && (
                    <div className="text-right font-mono tabular-nums text-xs">
                      <span className="font-semibold text-teal-700">
                        {formatDeltaTemp(
                          -simResult.projectedTempDropC,
                          temperatureUnit,
                        )}
                      </span>
                      <span className="ml-2 text-slate-500">mean drop</span>
                    </div>
                  )}
                </div>

                <div className="h-[380px]">
                  {activeCity && tracts.length > 0 ? (
                    <UrbanHeatMap
                      city={activeCity}
                      tracts={tracts}
                      sensors={sensors}
                      reports={reports}
                      cartography={cartography}
                      projectedTempByTractId={projectedTempByTractId}
                      showInteractiveLegend={false}
                      visibleOverride={{
                        'thermal-polygons': true,
                        'heat-density': false,
                        'canopy-columns': false,
                        'sensor-grid': false,
                        'citizen-reports': false,
                      }}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center bg-slate-100 text-xs text-slate-500">
                      Preparing simulation viewport...
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white">
                <div className="border-b border-slate-200 px-5 py-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Top Tract Cooling Gains
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Neighborhood</th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Baseline
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Projected
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          Cooling Gain
                        </th>
                        <th className="px-4 py-2.5 text-right font-medium">
                          HVI Shift
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(simResult?.affectedTracts ?? []).slice(0, 8).map((row) => (
                        <tr key={row.tractId} className="hover:bg-slate-50">
                          <td className="px-4 py-2.5 font-medium text-slate-900">
                            {row.name}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">
                            {formatTemp(row.baselineTempC, temperatureUnit)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium text-slate-900">
                            {formatTemp(row.projectedTempC, temperatureUnit)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-teal-700">
                            {formatDeltaTemp(-row.tempDropC, temperatureUnit)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono tabular-nums text-blue-700">
                            {row.baselineHvi.toFixed(1)} →{' '}
                            {row.projectedHvi.toFixed(1)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        )
        )}
      </div>
    </div>
  );
}
