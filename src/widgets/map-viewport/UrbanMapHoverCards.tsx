import type { MapHoverPayload } from '../../features/map-layers/plugin-registry.ts';
import { formatDeltaTemp, formatTemp, severityLabel, surfaceContextLabel, tierLabel } from '../../shared/lib/format.ts';
import type { CityProfile } from '../../shared/schemas/heat.ts';
import { getMapPopupPosition } from '../../shared/map/map-contracts.ts';
import type { OfficialMapHover } from './use-urban-map-interactions.ts';

interface UrbanMapHoverCardsProps {
  city: CityProfile;
  officialHover: OfficialMapHover | null;
  hoverPayload: MapHoverPayload | null;
  temperatureUnit: 'C' | 'F';
  maxHoverLeft: number;
  pickPinOnMapMode: boolean;
  projectedTempByTractId?: Map<string, number>;
}

export function UrbanMapHoverCards({ city, officialHover, hoverPayload, temperatureUnit, maxHoverLeft, pickPinOnMapMode, projectedTempByTractId }: UrbanMapHoverCardsProps) {
  const officialPopupPosition = officialHover ? getMapPopupPosition(officialHover, maxHoverLeft) : null;
  const payloadPopupPosition = hoverPayload ? getMapPopupPosition(hoverPayload, maxHoverLeft) : null;
  const officialHoverKind = officialHover
    ? officialHover.properties.thermalComparisonStatus != null ? 'comparison'
      : officialHover.properties.ecostressSurfaceTempC != null ? 'ecostress'
        : officialHover.properties.landsatSurfaceTempC != null ? 'landsat' : 'acs'
    : null;

  return (
    <>
      {officialHover && !pickPinOnMapMode && (
        <div className="pointer-events-none absolute z-20 max-w-[290px] rounded-md border border-violet-200 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-xs" style={{ left: officialPopupPosition?.x, top: officialPopupPosition?.y }}>
          <div className="text-xs font-semibold text-slate-900">{String(officialHover.properties.NAME ?? 'Census tract')}</div>
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-violet-700">
            {officialHoverKind === 'comparison' ? 'Cross-sensor comparison' : officialHoverKind === 'ecostress' ? 'ECOSTRESS thermal evidence' : officialHoverKind === 'landsat' ? 'Landsat thermal evidence' : 'ACS social vulnerability screen'}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-slate-600">
            {officialHoverKind === 'comparison' ? 'ECOSTRESS minus Landsat. Dates differ, so this is seasonal comparison—not same-day validation.' : officialHoverKind === 'ecostress' ? 'NASA ECOSTRESS land-surface temperature after cloud, water, QC, and error filtering—not air temperature.' : officialHoverKind === 'landsat' ? 'Landsat land-surface temperature after per-pixel QA filtering—not air temperature.' : 'Relative socioeconomic screening—not measured temperature.'}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
            {officialHoverKind === 'acs' && <>
              <span className="text-slate-500">Screen score</span><span className="text-right font-mono font-semibold text-violet-800">{Number.isFinite(Number(officialHover.properties.equityIndex)) ? `${officialHover.properties.equityIndex}/100` : 'Unavailable'}</span>
              <span className="text-slate-500">Median income</span><span className="text-right font-mono font-semibold text-slate-900">{Number.isFinite(Number(officialHover.properties.medianIncomeUsd)) ? `$${Number(officialHover.properties.medianIncomeUsd).toLocaleString()}` : 'Unavailable'}</span>
              <span className="text-slate-500">No internet</span><span className="text-right font-mono font-semibold text-slate-900">{Number.isFinite(Number(officialHover.properties.noInternetPct)) ? `${Number(officialHover.properties.noInternetPct).toFixed(1)}%` : 'Unavailable'}</span>
            </>}
            {officialHover.properties.landsatSurfaceTempC != null && <><span className="text-slate-500">Landsat surface</span><span className="text-right font-mono font-semibold text-orange-700">{formatTemp(Number(officialHover.properties.landsatSurfaceTempC), temperatureUnit)}</span></>}
            {officialHover.properties.ecostressSurfaceTempC != null && <>
              <span className="text-slate-500">ECOSTRESS surface</span><span className="text-right font-mono font-semibold text-red-700">{formatTemp(Number(officialHover.properties.ecostressSurfaceTempC), temperatureUnit)}</span>
              <span className="text-slate-500">ECOSTRESS error</span><span className="text-right font-mono font-semibold text-slate-900">±{Number(officialHover.properties.ecostressLSTErrorC).toFixed(1)}°</span>
            </>}
            {officialHover.properties.thermalDifferenceC != null && <>
              <span className="text-slate-500">ECOSTRESS − Landsat</span><span className="text-right font-mono font-semibold text-teal-700">{Number(officialHover.properties.thermalDifferenceC) > 0 ? '+' : ''}{Number(officialHover.properties.thermalDifferenceC).toFixed(1)}°</span>
              <span className="text-slate-500">Comparison</span><span className="text-right font-semibold text-slate-900">{String(officialHover.properties.thermalComparisonStatus).replaceAll('-', ' ')}</span>
            </>}
          </div>
          <div className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] leading-3.5 text-slate-500">{officialHoverKind === 'acs' ? 'ACS 2018–22 · U.S. Census Bureau Planning Database. For prioritization, not individual prediction.' : 'Official tract geometry · quality-filtered land-surface evidence. Inspect source metadata for acquisition and coverage.'}</div>
        </div>
      )}

      {hoverPayload && !officialHover && !pickPinOnMapMode && (
        <div className="pointer-events-none absolute z-20 max-w-xs rounded-md border border-slate-200 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-xs" style={{ left: payloadPopupPosition?.x, top: payloadPopupPosition?.y }}>
          {hoverPayload.kind === 'tract' && <div><div className="text-xs font-semibold text-slate-900">{hoverPayload.data.name}</div><div className="text-[11px] text-slate-500">{hoverPayload.data.district} · {tierLabel(hoverPayload.data.equityPriorityTier)}</div><div className="mt-1.5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-1.5 text-[11px]"><div><div className="text-slate-500">Surface</div><div className="font-mono tabular-nums font-semibold text-slate-900">{formatTemp(projectedTempByTractId?.get(hoverPayload.data.id) ?? hoverPayload.data.landSurfaceTempC, temperatureUnit)}</div></div><div><div className="text-slate-500">Canopy</div><div className="font-mono tabular-nums font-semibold text-teal-700">{hoverPayload.data.treeCanopyPct.toFixed(1)}%</div></div><div><div className="text-slate-500">HVI</div><div className="font-mono tabular-nums font-semibold text-slate-900">{hoverPayload.data.heatVulnerabilityIndex.toFixed(1)}</div></div></div></div>}
          {hoverPayload.kind === 'sensor' && <div><div className="text-xs font-semibold text-slate-900">{hoverPayload.data.label}</div><div className="text-[11px] text-slate-500">{hoverPayload.data.installedBy} · {hoverPayload.data.status === 'active' ? 'Active Node' : 'Maintenance'}</div><div className="mt-1 flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-800"><span>{formatTemp(hoverPayload.data.currentTempC, temperatureUnit)}</span><span>{hoverPayload.data.humidityPct}% RH</span></div></div>}
          {hoverPayload.kind === 'report' && <div><div className="text-xs font-semibold text-slate-900">{hoverPayload.data.neighborhood}</div><div className="text-[11px] text-slate-500">{severityLabel(hoverPayload.data.severity)} · {surfaceContextLabel(hoverPayload.data.surfaceContext)}</div><p className="mt-1 line-clamp-2 text-[11px] text-slate-700">{hoverPayload.data.description}</p><div className="mt-1 text-[11px] font-mono tabular-nums text-slate-600">Est. {formatTemp(hoverPayload.data.ambientEstimateC, temperatureUnit)} ({formatDeltaTemp(hoverPayload.data.ambientEstimateC - city.baselineMeanTempC, temperatureUnit)})</div></div>}
          {hoverPayload.kind === 'wildfire' && <div><div className="flex items-center gap-1.5 text-xs font-semibold text-red-800"><span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />Wildfire scenario</div><div className="mt-1 text-xs font-semibold text-slate-900">{hoverPayload.data.name}</div><div className="mt-1.5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-1.5 text-[11px]"><div><div className="text-slate-500">Estimated footprint</div><div className="font-mono tabular-nums font-semibold text-slate-900">{hoverPayload.data.acres.toLocaleString()} acres</div></div><div><div className="text-slate-500">Contained</div><div className="font-mono tabular-nums font-semibold text-red-700">{hoverPayload.data.containmentPct}%</div></div></div><div className="mt-1.5 text-[10px] text-slate-500">{hoverPayload.data.sourceLabel} · {hoverPayload.data.confidenceLabel}</div></div>}
        </div>
      )}
    </>
  );
}
