import { Building2, Columns2, CloudFog, Flame, LoaderCircle, Map as MapIcon, Route, ShieldAlert, Table2, Wind } from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useAnalyticsQuery,
  useCartographyQuery,
  useCitiesQuery,
  useReportsQuery,
  useSensorsQuery,
  useTractsQuery,
  useMultihazardPreviewQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import { LayerRegistryPanel } from '../features/layer-control/LayerRegistryPanel.tsx';
import { EvidenceLedger } from '../features/data-provenance/EvidenceLedger.tsx';
import { formatTemp } from '../shared/lib/format.ts';
import { VulnerabilityDataGrid } from '../widgets/equity-grid/VulnerabilityDataGrid.tsx';
import { UrbanHeatMap } from '../widgets/map-viewport/UrbanHeatMap.tsx';
import { TractInspectorPanel } from '../widgets/tract-inspector/TractInspectorPanel.tsx';

type DashboardViewMode = 'split' | 'map' | 'grid';
type ExplorerLens = 'evidence' | 'resilience';

export function ExplorerPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const selectTract = useAtlasStore((s) => s.selectTract);
  const setHoveredTract = useAtlasStore((s) => s.setHoveredTract);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const [viewMode, setViewMode] = useState<DashboardViewMode>('split');
  const [lens, setLens] = useState<ExplorerLens>('evidence');

  const {
    data: cities = [],
    isError: citiesError,
    isLoading: citiesLoading,
    refetch: refetchCities,
  } = useCitiesQuery();
  const {
    data: tracts = [],
    isLoading: tractsLoading,
    isFetching: tractsFetching,
    isError: tractsError,
    refetch: refetchTracts,
  } = useTractsQuery(activeCityId);
  const { data: analytics } = useAnalyticsQuery(activeCityId);
  const { data: sensors = [] } = useSensorsQuery(activeCityId);
  const { data: reports = [] } = useReportsQuery(activeCityId);
  const { data: cartography = [] } = useCartographyQuery(activeCityId);
  const { data: multihazardPreview } = useMultihazardPreviewQuery(activeCityId);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? cities[0],
    [cities, activeCityId],
  );

  const telemetryError =
    citiesError || tractsError || (!citiesLoading && cities.length === 0);

  // Keep the query cache warm during a city switch without briefly drawing
  // the previous city's polygons over the new camera position.
  const cityTracts = useMemo(
    () => tracts.filter((tract) => tract.cityId === activeCityId),
    [tracts, activeCityId],
  );

  const selectedTract = useMemo(
    () => cityTracts.find((t) => t.id === selectedTractId) ?? null,
    [cityTracts, selectedTractId],
  );

  const workspaceSwitcher = (
    <div
      role="group"
      aria-label="Dashboard workspace layout"
      className="flex w-full items-center gap-0.5 rounded-md border border-slate-200 bg-slate-100 p-0.5 sm:w-auto"
    >
      {(
        [
          { id: 'split', label: 'Map + Grid', Icon: Columns2 },
          { id: 'map', label: 'Map Only', Icon: MapIcon },
          { id: 'grid', label: 'Data Grid', Icon: Table2 },
        ] as const
      ).map(({ id, label, Icon }) => {
        const active = viewMode === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => setViewMode(id)}
            className={`inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 truncate rounded px-2 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:flex-none sm:px-2.5 ${
              active
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );

  const lensSwitcher = (
    <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5" role="group" aria-label="Explorer analysis lens">
      {(['evidence', 'resilience'] as const).map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => setLens(option)}
          className={`cursor-pointer rounded px-2.5 py-1 text-xs font-medium transition-colors ${lens === option ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'}`}
        >
          {option === 'evidence' ? 'Evidence' : 'Resilience'}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col overflow-visible md:h-[calc(100dvh-3.5rem)] md:min-h-0 md:overflow-hidden">
      <CityToolbar
        cities={cities}
        showExtrusionToggle={viewMode !== 'grid'}
        rightActions={workspaceSwitcher}
      />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside className="min-w-0 w-full max-h-[38dvh] shrink-0 overflow-y-auto border-b border-slate-200 bg-white p-3 sm:p-5 md:max-h-none md:w-[320px] md:border-b-0 md:border-r lg:w-[360px]">
          <div className="mb-4 border-b border-slate-200 pb-4">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-700">
              Urban heat atlas
            </div>
            <h1 className="mt-1 text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
              Heat equity explorer
            </h1>
            <p className="mt-1 max-w-[34rem] text-xs leading-relaxed text-slate-600">
              Find the neighborhoods where heat exposure and cooling access need
              attention first.
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {activeCity?.name ?? 'Selected city'} atlas
            </div>
            <div className="mt-3">{lensSwitcher}</div>
          </div>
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
            <EvidenceLedger cityId={activeCityId} />
          </div>

          <div className="py-4">
            <TractInspectorPanel tract={selectedTract} />
          </div>

          {lens === 'resilience' && multihazardPreview && (
            <section className="mb-4 rounded-xl border border-orange-200 bg-orange-50 p-3" aria-labelledby="resilience-brief-heading">
              <div className="flex items-center gap-2 text-orange-900">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                <h2 id="resilience-brief-heading" className="text-xs font-semibold">Resilience brief</h2>
              </div>
              <p className="mt-1 text-[11px] leading-5 text-orange-950/75">
                Where heat stress meets smoke, mobility disruption, and limited refuge capacity.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div className="rounded-md border border-orange-200 bg-white/70 p-2"><CloudFog className="h-3.5 w-3.5 text-slate-600" /><div className="mt-1 text-[10px] text-slate-500">Reachable</div><div className="font-mono text-sm font-semibold text-slate-950">{multihazardPreview.reachablePopulation.toLocaleString()}</div></div>
                <div className="rounded-md border border-orange-200 bg-white/70 p-2"><Building2 className="h-3.5 w-3.5 text-emerald-700" /><div className="mt-1 text-[10px] text-slate-500">Refuge capacity</div><div className="font-mono text-sm font-semibold text-slate-950">{multihazardPreview.availableRefugeCapacity.toLocaleString()}</div></div>
                <div className="rounded-md border border-orange-200 bg-white/70 p-2"><Route className="h-3.5 w-3.5 text-blue-700" /><div className="mt-1 text-[10px] text-slate-500">Median route</div><div className="font-mono text-sm font-semibold text-slate-950">{multihazardPreview.medianRouteMinutes} min</div></div>
                <div className="rounded-md border border-orange-200 bg-white/70 p-2"><Flame className="h-3.5 w-3.5 text-red-700" /><div className="mt-1 text-[10px] text-slate-500">Unmet demand</div><div className="font-mono text-sm font-semibold text-red-800">{multihazardPreview.unmetRefugeDemand.toLocaleString()}</div></div>
              </div>
              <div className="mt-3 flex items-center gap-1.5 border-t border-orange-200 pt-2 text-[10px] text-orange-900/70"><Wind className="h-3 w-3" /> Synthetic planning preview · confidence {Math.round(multihazardPreview.routeConfidence * 100)}%</div>
            </section>
          )}

          <div className="border-t border-slate-200 pt-4">
            <LayerRegistryPanel tracts={cityTracts} />
          </div>
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-visible bg-slate-100 md:overflow-hidden">
          {viewMode !== 'grid' && (
            <div
              className={`relative min-h-[360px] flex-1 md:min-h-[320px] ${
                viewMode === 'split' ? 'border-b border-slate-200' : ''
              }`}
            >
              {telemetryError ? (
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
              ) : activeCity ? (
                <div className="relative h-full">
                  <UrbanHeatMap
                    city={activeCity}
                    tracts={cityTracts}
                    sensors={sensors}
                    reports={reports}
                    cartography={cartography}
                  />
                  {lens === 'resilience' && (
                    <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-[280px] rounded-lg border border-orange-200 bg-white/95 px-3 py-2 shadow-sm backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-xs font-semibold text-orange-950"><ShieldAlert className="h-3.5 w-3.5" /> Resilience Lens</div>
                      <p className="mt-1 text-[10px] leading-4 text-slate-600">Derived planning proxy: heat + smoke + route disruption + refuge capacity.</p>
                    </div>
                  )}
                  {tractsFetching && (
                    <div
                      className="pointer-events-none absolute left-1/2 top-3 z-20 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-blue-200 bg-white/95 px-3 py-1.5 text-xs font-medium text-blue-800 shadow-sm backdrop-blur-sm"
                      role="status"
                      aria-live="polite"
                    >
                      <LoaderCircle
                        className="h-3.5 w-3.5 animate-spin"
                        aria-hidden="true"
                      />
                      Updating neighborhood telemetry…
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 bg-slate-100 p-6 text-center text-sm text-slate-600">
                  <span
                    className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-blue-700"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-slate-700">
                    Loading geospatial thermal canvas…
                  </span>
                  <span className="text-xs text-slate-500">
                    Fetching boundaries, neighborhoods, and telemetry.
                  </span>
                </div>
              )}
            </div>
          )}

          {viewMode !== 'map' && (
            <section
              aria-label="Neighborhood Vulnerability Data Grid"
              className={`min-h-0 bg-white ${
                viewMode === 'grid' ? 'flex flex-1 flex-col' : 'shrink-0'
              }`}
            >
              <VulnerabilityDataGrid
                city={activeCity}
                tracts={cityTracts}
                isLoading={tractsLoading}
                selectedTractId={selectedTractId}
                onSelectTract={(tractId) => selectTract(tractId)}
                onHoverTract={setHoveredTract}
                heightClassName={
                  viewMode === 'grid'
                    ? 'h-[calc(100dvh-10.5rem)] sm:h-[calc(100dvh-12.5rem)]'
                    : 'h-[300px] sm:h-[320px] md:h-[216px]'
                }
                className="border-0"
              />
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
