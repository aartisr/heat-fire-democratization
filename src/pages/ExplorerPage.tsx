import { motion } from 'motion/react';
import { useMemo } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useAnalyticsQuery,
  useCartographyQuery,
  useCitiesQuery,
  useReportsQuery,
  useSensorsQuery,
  useTractsQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import { LayerRegistryPanel } from '../features/layer-control/LayerRegistryPanel.tsx';
import { formatTemp } from '../shared/lib/format.ts';
import { UrbanHeatMap } from '../widgets/map-viewport/UrbanHeatMap.tsx';
import { TractInspectorPanel } from '../widgets/tract-inspector/TractInspectorPanel.tsx';

export function ExplorerPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);

  const {
    data: cities = [],
    isError: citiesError,
    refetch: refetchCities,
  } = useCitiesQuery();
  const {
    data: tracts = [],
    isLoading: tractsLoading,
    isError: tractsError,
    refetch: refetchTracts,
  } = useTractsQuery(activeCityId);
  const { data: analytics } = useAnalyticsQuery(activeCityId);
  const { data: sensors = [] } = useSensorsQuery(activeCityId);
  const { data: reports = [] } = useReportsQuery(activeCityId);
  const { data: cartography = [] } = useCartographyQuery(activeCityId);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? cities[0],
    [cities, activeCityId],
  );

  const selectedTract = useMemo(
    () => tracts.find((t) => t.id === selectedTractId) ?? null,
    [tracts, selectedTractId],
  );

  return (
    <div className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden">
      <CityToolbar cities={cities} />

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="w-full shrink-0 overflow-y-auto border-b border-slate-200 bg-white p-5 lg:w-[372px] lg:border-b-0 lg:border-r">
          {analytics ? (
            <motion.div
              key={activeCityId}
              initial={{ opacity: 0.75 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.16 }}
              className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-slate-200 pb-4"
            >
              <div>
                <div className="text-xs text-slate-500">Mean Surface Temp</div>
                <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {formatTemp(analytics.meanSurfaceTempC, temperatureUnit)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Peak Heat Island</div>
                <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-red-700">
                  {formatTemp(analytics.maxSurfaceTempC, temperatureUnit)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Mean Tree Canopy</div>
                <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-teal-700">
                  {analytics.meanCanopyPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Critical Tracts</div>
                <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
                  {analytics.criticalTractCount} of {analytics.tractCount}
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="grid grid-cols-2 gap-3 border-b border-slate-200 pb-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded bg-slate-100"
                />
              ))}
            </div>
          )}

          <div className="py-4">
            <TractInspectorPanel tract={selectedTract} />
          </div>

          <div className="border-t border-slate-200 pt-4">
            <LayerRegistryPanel tracts={tracts} />
          </div>
        </aside>

        <main className="relative min-h-[380px] flex-1">
          {citiesError || tractsError ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 bg-slate-100 p-6 text-center">
              <p className="text-sm font-medium text-slate-900">
                Unable to load geospatial telemetry
              </p>
              <button
                type="button"
                onClick={() => {
                  void refetchCities();
                  void refetchTracts();
                }}
                className="cursor-pointer rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Retry Connection
              </button>
            </div>
          ) : activeCity && !tractsLoading ? (
            <UrbanHeatMap
              city={activeCity}
              tracts={tracts}
              sensors={sensors}
              reports={reports}
              cartography={cartography}
            />
          ) : (
            <div className="flex h-full items-center justify-center bg-slate-100 text-sm text-slate-500">
              Loading geospatial thermal canvas...
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
