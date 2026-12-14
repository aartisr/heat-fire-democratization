import { ChevronDown, ChevronUp, Info, Layers3, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { formatTemp } from '../../shared/lib/format.ts';
import type {
  CitizenReport,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
  WildfireEvent,
} from '../../shared/schemas/heat.ts';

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

  const stats = useMemo(() => {
    const denseCanopy = tracts.filter((t) => t.treeCanopyPct >= 22).length;
    const moderateCanopy = tracts.filter(
      (t) => t.treeCanopyPct >= 13 && t.treeCanopyPct < 22,
    ).length;
    const lowCanopy = tracts.filter((t) => t.treeCanopyPct < 13).length;
    const visibleTracts = tracts.filter(
      (t) => t.heatVulnerabilityIndex >= minHviFilter,
    ).length;
    const communitySensors = sensors.filter(
      (s) => s.sensorType === 'community_iot',
    ).length;
    const municipalSensors = sensors.filter(
      (s) => s.sensorType === 'municipal_station',
    ).length;

    return {
      denseCanopy,
      moderateCanopy,
      lowCanopy,
      visibleTracts,
      communitySensors,
      municipalSensors,
    };
  }, [tracts, sensors, minHviFilter]);

  const hasCustomFilters =
    minHviFilter > 0 ||
    Math.abs(layerOpacity - 0.78) > 0.02 ||
    sensorTypeFilter !== 'all';

  return (
    <TooltipProvider>
      <Card
        size="sm"
        className="w-[calc(100vw-1.5rem)] max-w-[320px] gap-0 rounded-lg border border-slate-200 bg-white/95 py-0 shadow-md ring-0 backdrop-blur-xs sm:w-[320px]"
      >
        <Collapsible open={open} onOpenChange={handleOpenChange}>
          <CardHeader className={`flex flex-row items-center justify-between gap-2 px-3.5 py-2.5 ${open ? 'border-b border-slate-200' : ''}`}>
            <div className="min-w-0">
              <CardTitle className="flex items-center gap-1.5 text-xs font-semibold tracking-tight text-slate-900">
                <Layers3 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>{open ? 'Geospatial Layers & Legend' : 'Map layers'}</span>
              </CardTitle>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                {stats.visibleTracts}/{tracts.length} tracts · {sensors.length}{' '}
                nodes
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {hasCustomFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={resetLegendFilters}
                  aria-label="Reset legend filters"
                  title="Reset legend filters"
                  className="cursor-pointer text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                </Button>
              )}
              <CollapsibleTrigger
                aria-label={open ? 'Collapse legend' : 'Expand legend'}
                className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
              >
                {open ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" />
                )}
              </CollapsibleTrigger>
            </div>
          </CardHeader>

          <CollapsibleContent>
            <CardContent className="space-y-3.5 px-3.5 py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-blue-700 bg-blue-100/40" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">
                    City boundary
                  </span>
                  <Tooltip>
                    <TooltipTrigger
                      aria-label="City boundary data source"
                      className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700"
                    >
                      <Info className="h-3 w-3" />
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      Official boundary geometry from the U.S. Census Bureau
                      TIGERweb Incorporated Places layer (2026 vintage). If
                      unavailable, the app uses a transparent, deterministic
                      coverage boundary derived from mapped tracts.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Switch
                  size="sm"
                  checked={boundaryActive}
                  onCheckedChange={(checked) =>
                    toggleLayer('city-boundary', checked)
                  }
                  aria-label="Toggle city boundary"
                />
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs border border-slate-400 bg-slate-200/50" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">
                    ACS social vulnerability screen
                  </span>
                  <Tooltip>
                    <TooltipTrigger
                      aria-label="Census tract coverage details"
                      className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700"
                    >
                      <Info className="h-3 w-3" />
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      A relative screening score from Census ACS indicators. It
                      is not a temperature, a diagnosis, or a prediction of
                      who will be harmed.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Switch
                  size="sm"
                  checked={censusTractsActive}
                  onCheckedChange={(checked) =>
                    toggleLayer('census-tracts', checked)
                  }
                  aria-label="Toggle Census tract coverage"
                />
              </div>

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

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs border border-orange-500 bg-orange-400/70" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">Landsat thermal evidence</span>
                  <Tooltip>
                    <TooltipTrigger aria-label="Landsat thermal evidence details" className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700">
                      <Info className="h-3 w-3" />
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      Cloud-screened Landsat Collection 2 Level-2 ST_B10 land-surface temperature joined to official Census tracts. Scene IDs and coverage are in the evidence ledger.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Switch size="sm" checked={landsatThermalActive} onCheckedChange={(checked) => toggleLayer('landsat-thermal', checked)} aria-label="Toggle Landsat thermal evidence" />
              </div>

              <Separator />

              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-xs border border-red-700 bg-red-500/70" aria-hidden="true" />
                  <span className="text-xs font-semibold text-slate-900">ECOSTRESS comparison</span>
                  <Tooltip>
                    <TooltipTrigger aria-label="ECOSTRESS validation details" className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700">
                      <Info className="h-3 w-3" />
                    </TooltipTrigger>
                    <TooltipContent side="right">
                      Independent NASA ECOSTRESS Collection 2 surface-temperature observations at approximately 70 m, quality-filtered by cloud, water, QC, and error masks. Dates differ from Landsat, so this is comparison evidence—not same-day validation.
                    </TooltipContent>
                  </Tooltip>
                </div>
                <Switch size="sm" checked={ecostressThermalActive} onCheckedChange={(checked) => toggleLayer('ecostress-thermal', checked)} aria-label="Toggle ECOSTRESS validation" />
              </div>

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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Planning proxy: heat &amp; vulnerability
                    </span>
                    <Tooltip>
                      <TooltipTrigger
                        aria-label="Heat index telemetry details"
                        className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700"
                      >
                        <Info className="h-3 w-3" />
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        Demonstration planning polygons from the app’s domain
                        model. Use the separate Landsat thermal evidence layer
                        for satellite-derived surface temperature.
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <Switch
                    size="sm"
                    checked={heatActive}
                    onCheckedChange={(checked) =>
                      toggleLayer('thermal-polygons', checked)
                    }
                    aria-label="Toggle surface heat polygons"
                  />
                </div>

                <div>
                  <div
                    className="h-2 w-full rounded-xs"
                    style={{
                      opacity: layerOpacity,
                      background:
                        'linear-gradient(90deg, #0D9488 0%, #38BDF8 28%, #F59E0B 55%, #EA580C 78%, #DC2626 100%)',
                    }}
                  />
                  <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                    <span>
                      Cool {formatTemp(city.baselineMeanTempC - 3, temperatureUnit)}
                    </span>
                    <span>
                      Base {formatTemp(city.baselineMeanTempC, temperatureUnit)}
                    </span>
                    <span>
                      UHI {formatTemp(city.baselineMeanTempC + 5, temperatureUnit)}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-0.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">Min HVI</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {minHviFilter === 0 ? 'All' : `≥ ${minHviFilter}`}
                      </span>
                    </div>
                    <Slider
                      aria-label="Filter tracts by minimum heat vulnerability index"
                      min={0}
                      max={80}
                      step={5}
                      value={[minHviFilter]}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        setMinHviFilter(next);
                      }}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-slate-600">Opacity</span>
                      <span className="font-mono tabular-nums font-medium text-slate-900">
                        {Math.round(layerOpacity * 100)}%
                      </span>
                    </div>
                    <Slider
                      aria-label="Adjust thermal layer opacity"
                      min={25}
                      max={100}
                      step={5}
                      value={[Math.round(layerOpacity * 100)]}
                      onValueChange={(val) => {
                        const next = Array.isArray(val) ? val[0] : val;
                        setLayerOpacity(next / 100);
                      }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-0.5 text-[11px]">
                  <span className="text-slate-600">Thermal plume field</span>
                  <Switch
                    size="sm"
                    checked={plumeActive}
                    onCheckedChange={(checked) =>
                      toggleLayer('heat-density', checked)
                    }
                    aria-label="Toggle thermal plume heatmap"
                  />
                </div>
              </div>

              <Separator />

              {/* 2. Tree Canopy */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Tree Canopy Coverage
                    </span>
                    <Tooltip>
                      <TooltipTrigger
                        aria-label="Tree canopy data source"
                        className="inline-flex cursor-help items-center text-slate-400 hover:text-slate-700"
                      >
                        <Info className="h-3 w-3" />
                      </TooltipTrigger>
                      <TooltipContent side="right">
                        3D column height represents NAIP &amp; LiDAR fractional
                        canopy cover per neighborhood tract.
                      </TooltipContent>
                    </Tooltip>
                  </div>
                  <Switch
                    size="sm"
                    checked={canopyActive}
                    onCheckedChange={(checked) =>
                      toggleLayer('canopy-columns', checked)
                    }
                    aria-label="Toggle tree canopy columns"
                  />
                </div>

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

                <div className="grid grid-cols-3 gap-1 rounded-md border border-slate-200 bg-slate-100 p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'all', label: `All (${sensors.length})` },
                      {
                        id: 'community_iot',
                        label: `IoT (${stats.communitySensors})`,
                      },
                      {
                        id: 'municipal_station',
                        label: `City (${stats.municipalSensors})`,
                      },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSensorTypeFilter(opt.id)}
                      className={`cursor-pointer whitespace-nowrap rounded px-1.5 py-1 font-medium transition-colors ${
                        sensorTypeFilter === opt.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full border border-white bg-blue-700 shadow-2xs"
                      />
                      <span>Community IoT</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full border border-white bg-slate-900 shadow-2xs"
                      />
                      <span>Municipal</span>
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-600">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full border border-white bg-red-700 shadow-2xs"
                      />
                      <span className="font-mono tabular-nums">
                        {reports.length} reports
                      </span>
                    </span>
                    <Switch
                      size="sm"
                      checked={reportActive}
                      onCheckedChange={(checked) =>
                        toggleLayer('citizen-reports', checked)
                      }
                      aria-label="Toggle citizen heat reports"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-md border border-red-100 bg-red-50/70 px-2.5 py-2 text-[11px]">
                  <div className="min-w-0">
                    <div className="font-semibold text-red-900">Wildfire incident zones</div>
                    <div className="truncate text-red-800/70">
                      {wildfires.length} planning {wildfires.length === 1 ? 'scenario' : 'scenarios'} · not live emergency data
                    </div>
                  </div>
                  <Switch
                    size="sm"
                    checked={wildfireActive}
                    onCheckedChange={(checked) =>
                      toggleLayer('wildfire-events', checked)
                    }
                    aria-label="Toggle wildfire incident zones"
                  />
                </div>
              </div>
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    </TooltipProvider>
  );
}
