import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { usePluginsQuery } from '../../entities/tract/api/use-city-queries.ts';
import { formatTemp, tierLabel, tierTextClass } from '../../shared/lib/format.ts';
import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

export function LayerRegistryPanel({
  tracts,
}: {
  tracts: NeighborhoodTract[];
}) {
  const activeCityId = useAtlasStore((s) => s.activeCityId);
  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const selectTract = useAtlasStore((s) => s.selectTract);
  const setHoveredTract = useAtlasStore((s) => s.setHoveredTract);
  const minHviFilter = useAtlasStore((s) => s.minHviFilter);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const [showSources, setShowSources] = useState(false);

  const { data: dataSources } = usePluginsQuery(activeCityId);

  const rankedTracts = useMemo(() => {
    return [...tracts]
      .filter((t) => t.heatVulnerabilityIndex >= minHviFilter)
      .sort((a, b) => b.heatVulnerabilityIndex - a.heatVulnerabilityIndex);
  }, [tracts, minHviFilter]);

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Neighborhood Priority Index
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {rankedTracts.length} tracts
          </span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          Ranked by composite Heat Vulnerability Index (HVI). Click to fly to a
          tract.
        </p>

        <div className="mt-3 max-h-[264px] divide-y divide-slate-200 overflow-y-auto border-y border-slate-200">
          {rankedTracts.map((tract, idx) => {
            const isSelected = selectedTractId === tract.id;
            return (
              <button
                key={tract.id}
                type="button"
                onClick={() => selectTract(tract.id)}
                onMouseEnter={() => setHoveredTract(tract.id)}
                onMouseLeave={() => setHoveredTract(null)}
                className={`flex w-full cursor-pointer items-center justify-between gap-3 px-2 py-2.5 text-left transition-colors ${
                  isSelected
                    ? 'bg-blue-50/80'
                    : 'bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-4 shrink-0 font-mono tabular-nums text-[11px] text-slate-400">
                      {idx + 1}.
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {tract.name}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 pl-6 text-[11px] text-slate-500">
                    <span className={tierTextClass(tract.equityPriorityTier)}>
                      {tierLabel(tract.equityPriorityTier)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-teal-700">
                      {tract.treeCanopyPct.toFixed(1)}% canopy
                    </span>
                  </div>
                </div>

                <div className="shrink-0 text-right font-mono tabular-nums">
                  <div className="text-xs font-semibold text-slate-900">
                    {formatTemp(tract.landSurfaceTempC, temperatureUnit)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    HVI {tract.heatVulnerabilityIndex.toFixed(0)}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowSources((prev) => !prev)}
          className="flex w-full cursor-pointer items-center justify-between text-left text-xs font-medium text-slate-700 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <span>Registered Data Plugins ({dataSources?.length ?? 5})</span>
          {showSources ? (
            <ChevronDown className="h-4 w-4 text-slate-500" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-500" />
          )}
        </button>

        {showSources && dataSources && (
          <div className="mt-3 space-y-2.5">
            {dataSources.map((src) => (
              <div
                key={src.id}
                className="border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-slate-800">
                    {src.name}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    {src.recordCount} rows
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {src.attribution} · {src.cadence}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
