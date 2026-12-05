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
import { CoolingSimulatorWorkbench } from '../features/cooling-simulator/CoolingSimulatorWorkbench.tsx';
import { formatDeltaTemp, formatTemp } from '../shared/lib/format.ts';
import type { SimulationResult } from '../shared/schemas/heat.ts';
import { UrbanHeatMap } from '../widgets/map-viewport/UrbanHeatMap.tsx';

export function SimulatorPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);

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

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-slate-50">
      <CityToolbar cities={cities} />

      <div className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-6 p-6 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-5">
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

            <div className="h-[360px]">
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
                        {row.baselineHvi.toFixed(1)} → {row.projectedHvi.toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
