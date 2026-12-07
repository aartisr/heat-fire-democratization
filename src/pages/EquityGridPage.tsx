import { useMemo } from 'react';
import { useAtlasStore } from '../entities/city/model/use-atlas-store.ts';
import {
  useAnalyticsQuery,
  useCitiesQuery,
  usePluginsQuery,
  useTractsQuery,
} from '../entities/tract/api/use-city-queries.ts';
import { CityToolbar } from '../features/city-switcher/CityToolbar.tsx';
import { formatPopulation, formatTemp } from '../shared/lib/format.ts';
import { VulnerabilityDataGrid } from '../widgets/equity-grid/VulnerabilityDataGrid.tsx';

export function EquityGridPage() {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);

  const { data: cities = [] } = useCitiesQuery();
  const { data: tracts = [], isLoading } = useTractsQuery(activeCityId);
  const { data: analytics } = useAnalyticsQuery(activeCityId);
  const { data: plugins = [] } = usePluginsQuery(activeCityId);

  const activeCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) ?? cities[0],
    [cities, activeCityId],
  );

  return (
    <div className="flex min-h-[calc(100dvh-6rem)] flex-col bg-slate-50 md:min-h-[calc(100dvh-3.5rem)]">
      <CityToolbar cities={cities} showExtrusionToggle={false} />

      <div className="mx-auto w-full max-w-[1440px] space-y-5 p-4 sm:space-y-6 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Neighborhood Heat Equity Matrix
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Sort and filter census tracts by surface heat, canopy deficit, and
              income disparity. Click any row to zoom on the map.
            </p>
          </div>
        </div>

        {analytics && (
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-white p-5 sm:grid-cols-5">
            <div>
              <div className="text-xs text-slate-500">Covered Population</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {formatPopulation(analytics.totalPopulation)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Mean Surface Temp</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {formatTemp(analytics.meanSurfaceTempC, temperatureUnit)}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Mean Tree Canopy</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-teal-700">
                {analytics.meanCanopyPct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Critical Priority</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-red-700">
                {analytics.criticalTractCount} tracts
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Income–Heat Corr (r)</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                {analytics.incomeTempCorrelation.toFixed(2)}
              </div>
            </div>
          </div>
        )}

        <VulnerabilityDataGrid
          city={activeCity}
          tracts={tracts}
          isLoading={isLoading}
          selectedTractId={selectedTractId}
          className="rounded-lg"
        />

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">
            Active DuckDB Data Source Adapters
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Adapter</th>
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Attribution</th>
                  <th className="py-2 pr-4 font-medium">Update Cadence</th>
                  <th className="py-2 text-right font-medium">Records</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {plugins.map((plugin) => (
                  <tr key={plugin.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {plugin.name}
                    </td>
                    <td className="py-2.5 pr-4 capitalize text-slate-600">
                      {plugin.category}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {plugin.attribution}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {plugin.cadence}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-900">
                      {plugin.recordCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
