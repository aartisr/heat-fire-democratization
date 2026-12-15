import { Info } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Card,
  CardContent,
} from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
} from '@/components/ui/collapsible';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import type {
  CitizenReport,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
  WildfireEvent,
} from '../../shared/schemas/heat.ts';
import {
  buildInteractiveMapLegendStats,
  buildInteractiveMapSensorFilterOptions,
  hasCustomInteractiveMapLegendFilters,
} from './interactive-map-legend-model.ts';
import { InteractiveLegendToggleRow } from './InteractiveLegendToggleRow.tsx';
import { InteractiveThermalProxyControls } from './InteractiveThermalProxyControls.tsx';
import { InteractiveSensorFilterKey } from './InteractiveSensorFilterKey.tsx';
import { InteractiveCivicObservationControls } from './InteractiveCivicObservationControls.tsx';
import { InteractiveLegendHeader } from './InteractiveLegendHeader.tsx';

export function InteractiveMapLegend({
  city,
  tracts,
  sensors,
  reports,
  wildfires,
}: {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  wildfires: WildfireEvent[];
}) {
  const [open, setOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('urban-heat-legend-open') === 'true';
    } catch {
      return false;
    }
  });

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    try {
      window.localStorage.setItem('urban-heat-legend-open', String(nextOpen));
    } catch {
      // A blocked storage context should not prevent the control from working.
    }
  };

  const visibleLayerIds = useAtlasStore((s) => s.visibleLayerIds);
  const toggleLayer = useAtlasStore((s) => s.toggleLayer);
  const layerOpacity = useAtlasStore((s) => s.layerOpacity);
  const setLayerOpacity = useAtlasStore((s) => s.setLayerOpacity);
  const minHviFilter = useAtlasStore((s) => s.minHviFilter);
  const setMinHviFilter = useAtlasStore((s) => s.setMinHviFilter);
  const sensorTypeFilter = useAtlasStore((s) => s.sensorTypeFilter);
  const setSensorTypeFilter = useAtlasStore((s) => s.setSensorTypeFilter);
  const resetLegendFilters = useAtlasStore((s) => s.resetLegendFilters);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);

  const heatActive = visibleLayerIds['thermal-polygons'] ?? true;
  const boundaryActive = visibleLayerIds['city-boundary'] ?? true;
  const censusTractsActive = visibleLayerIds['census-tracts'] ?? true;
  const landsatThermalActive = visibleLayerIds['landsat-thermal'] ?? true;
  const ecostressThermalActive = visibleLayerIds['ecostress-thermal'] ?? true;
  const thermalComparisonActive = visibleLayerIds['thermal-comparison'] ?? true;
  const plumeActive = visibleLayerIds['heat-density'] ?? false;
  const canopyActive = visibleLayerIds['canopy-columns'] ?? true;
  const sensorActive = visibleLayerIds['sensor-grid'] ?? true;
  const reportActive = visibleLayerIds['citizen-reports'] ?? true;
  const wildfireActive = visibleLayerIds['wildfire-events'] ?? true;

  const stats = useMemo(() => buildInteractiveMapLegendStats(tracts, sensors, minHviFilter), [tracts, sensors, minHviFilter]);
  const hasCustomFilters = hasCustomInteractiveMapLegendFilters(minHviFilter, layerOpacity, sensorTypeFilter);

  return (
    <TooltipProvider>
      <Card
        size="sm"
        className="w-[calc(100vw-1.5rem)] max-w-[320px] gap-0 rounded-lg border border-slate-200 bg-white/95 py-0 shadow-md ring-0 backdrop-blur-xs sm:w-[320px]"
      >
        <Collapsible open={open} onOpenChange={handleOpenChange}>
          <InteractiveLegendHeader
            open={open}
            visibleTracts={stats.visibleTracts}
            totalTracts={tracts.length}
            sensorCount={sensors.length}
            hasCustomFilters={hasCustomFilters}
            onReset={resetLegendFilters}
          />

          <CollapsibleContent>
            <CardContent className="space-y-3.5 px-3.5 py-3">
              <InteractiveLegendToggleRow
                title="City boundary"
                ariaLabel="Toggle city boundary"
                checked={boundaryActive}
                onCheckedChange={(checked) => toggleLayer('city-boundary', checked)}
                swatchClassName="rounded-full border-2 border-blue-700 bg-blue-100/40"
                tooltip="Official boundary geometry from the U.S. Census Bureau TIGERweb Incorporated Places layer (2026 vintage). If unavailable, the app uses a transparent, deterministic coverage boundary derived from mapped tracts."
              />

              <Separator />

              <InteractiveLegendToggleRow
                title="ACS social vulnerability screen"
                ariaLabel="Toggle Census tract coverage"
                checked={censusTractsActive}
                onCheckedChange={(checked) => toggleLayer('census-tracts', checked)}
                swatchClassName="border border-slate-400 bg-slate-200/50"
                tooltip="A relative screening score from Census ACS indicators. It is not a temperature, a diagnosis, or a prediction of who will be harmed."
              />

              <div className="rounded-md border border-violet-100 bg-violet-50/70 p-2.5 text-[11px] leading-4 text-slate-700">
                <div className="font-semibold text-violet-950">How to read this layer</div>
                <p className="mt-1">
                  Purple means more socioeconomic factors that can make heat
                  harder to withstand relative to other tracts in this city.
                  Blue means fewer of those factors. It does not mean the air
                  or ground is cooler.
                </p>
                <div className="mt-2 h-1.5 rounded-full bg-gradient-to-r from-sky-200 via-sky-300 to-violet-700" />
                <div className="mt-1 flex justify-between text-[10px] text-slate-500">
                  <span>Lower relative screen</span>
                  <span>Higher relative screen</span>
                </div>
              </div>

              <Separator />

              <InteractiveLegendToggleRow
                title="Landsat thermal evidence"
                ariaLabel="Toggle Landsat thermal evidence"
                checked={landsatThermalActive}
                onCheckedChange={(checked) => toggleLayer('landsat-thermal', checked)}
                swatchClassName="border border-orange-500 bg-orange-400/70"
                tooltip="Cloud-screened Landsat Collection 2 Level-2 ST_B10 land-surface temperature joined to official Census tracts. Scene IDs and coverage are in the evidence ledger."
              />

              <Separator />

              <InteractiveLegendToggleRow
                title="ECOSTRESS comparison"
                ariaLabel="Toggle ECOSTRESS validation"
                checked={ecostressThermalActive}
                onCheckedChange={(checked) => toggleLayer('ecostress-thermal', checked)}
                swatchClassName="border border-red-700 bg-red-500/70"
                tooltip="Independent NASA ECOSTRESS Collection 2 surface-temperature observations at approximately 70 m, quality-filtered by cloud, water, QC, and error masks. Dates differ from Landsat, so this is comparison evidence—not same-day validation."
              />

              <Separator />

              <div className="rounded-md border border-teal-100 bg-teal-50/70 p-2.5 text-[11px] leading-4 text-slate-700">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-xs border border-teal-700 bg-teal-500/70" aria-hidden="true" />
                    <span className="text-xs font-semibold text-slate-900">Cross-sensor comparison</span>
                  </div>
                  <Switch size="sm" checked={thermalComparisonActive} onCheckedChange={(checked) => toggleLayer('thermal-comparison', checked)} aria-label="Toggle cross-sensor comparison" />
                </div>
                <p className="mt-1">
                  Compares ECOSTRESS minus Landsat for each tract. Teal means
                  within 2°C, amber means 2–5°C apart, and red means more than
                  5°C apart. Because the dates differ, amber/red usually signal
                  seasonal or surface-condition change—not a sensor failure.
                </p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] font-medium">
                  <span className="text-teal-700">● ≤2°C consistent</span>
                  <span className="text-amber-700">● 2–5°C seasonal</span>
                  <span className="text-red-700">● &gt;5°C changed</span>
                </div>
              </div>

              <Separator />

              {/* 1. Heat Index & Surface Thermal */}
              <div className="space-y-2">
                <InteractiveLegendToggleRow
                  title="Planning proxy: heat & vulnerability"
                  ariaLabel="Toggle surface heat polygons"
                  checked={heatActive}
                  onCheckedChange={(checked) => toggleLayer('thermal-polygons', checked)}
                  swatchClassName="border border-orange-600 bg-orange-400/70"
                  tooltip="Demonstration planning polygons from the app’s domain model. Use the separate Landsat thermal evidence layer for satellite-derived surface temperature."
                />

                <InteractiveThermalProxyControls
                  city={city}
                  temperatureUnit={temperatureUnit}
                  minHviFilter={minHviFilter}
                  onMinHviChange={setMinHviFilter}
                  layerOpacity={layerOpacity}
                  onOpacityChange={setLayerOpacity}
                  plumeActive={plumeActive}
                  onPlumeChange={(checked) => toggleLayer('heat-density', checked)}
                />
              </div>

              <Separator />

              {/* 2. Tree Canopy */}
              <div className="space-y-2">
                <InteractiveLegendToggleRow
                  title="Tree Canopy Coverage"
                  ariaLabel="Toggle tree canopy columns"
                  checked={canopyActive}
                  onCheckedChange={(checked) => toggleLayer('canopy-columns', checked)}
                  swatchClassName="bg-teal-600"
                  tooltip="3D column height represents NAIP & LiDAR fractional canopy cover per neighborhood tract."
                />

                <div className="grid grid-cols-3 gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-xs bg-teal-600"
                    />
                    <span className="truncate font-mono tabular-nums text-slate-700">
                      ≥22% ({stats.denseCanopy})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-xs bg-teal-400"
                    />
                    <span className="truncate font-mono tabular-nums text-slate-700">
                      13–21% ({stats.moderateCanopy})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-xs bg-slate-400"
                    />
                    <span className="truncate font-mono tabular-nums text-slate-700">
                      &lt;13% ({stats.lowCanopy})
                    </span>
                  </div>
                </div>
              </div>

              <Separator />

              {/* 3. Sensor Data & Citizen Observations */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Sensor Data &amp; Reports
                  </span>
                  <div className="flex items-center gap-2">
                    <Switch
                      size="sm"
                      checked={sensorActive}
                      onCheckedChange={(checked) =>
                        toggleLayer('sensor-grid', checked)
                      }
                      aria-label="Toggle microclimate sensors"
                    />
                  </div>
                </div>

                <InteractiveSensorFilterKey
                  options={buildInteractiveMapSensorFilterOptions(
                    sensors.length,
                    stats.communitySensors,
                    stats.municipalSensors,
                  )}
                  selected={sensorTypeFilter}
                  onSelect={setSensorTypeFilter}
                />

                <InteractiveCivicObservationControls
                  reportCount={reports.length}
                  reportsVisible={reportActive}
                  onReportsVisibleChange={(checked) => toggleLayer('citizen-reports', checked)}
                  wildfireCount={wildfires.length}
                  wildfiresVisible={wildfireActive}
                  onWildfiresVisibleChange={(checked) => toggleLayer('wildfire-events', checked)}
                />
              </div>
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    </TooltipProvider>
  );
}
