import { ChevronDown, ChevronUp, Info, RotateCcw } from 'lucide-react';
import { useState } from 'react';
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export type GeoLayerId = 'heatIsland' | 'treeCanopy' | 'sensors';

export interface LayerControlState {
  visible: boolean;
  opacity: number;
}

export type GeoLayerControls = Record<GeoLayerId, LayerControlState>;

export const DEFAULT_GEO_LAYER_CONTROLS: GeoLayerControls = {
  heatIsland: { visible: true, opacity: 0.72 },
  treeCanopy: { visible: true, opacity: 0.8 },
  sensors: { visible: true, opacity: 0.92 },
};

export interface LayerLegendProps {
  controls?: GeoLayerControls;
  defaultControls?: GeoLayerControls;
  onChange?: (nextControls: GeoLayerControls) => void;
  onReset?: () => void;
  title?: string;
  subtitle?: string;
  heatRangeLabels?: {
    cool: string;
    base: string;
    severe: string;
  };
  defaultOpen?: boolean;
  className?: string;
}

export function LayerLegend({
  controls: controlledControls,
  defaultControls = DEFAULT_GEO_LAYER_CONTROLS,
  onChange,
  onReset,
  title = 'Geospatial Layer Legend',
  subtitle,
  heatRangeLabels,
  defaultOpen = true,
  className,
}: LayerLegendProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [internalControls, setInternalControls] =
    useState<GeoLayerControls>(defaultControls);

  const activeControls = controlledControls ?? internalControls;

  const updateLayer = (
    layerId: GeoLayerId,
    patch: Partial<LayerControlState>,
  ) => {
    const next: GeoLayerControls = {
      ...activeControls,
      [layerId]: {
        ...activeControls[layerId],
        ...patch,
      },
    };
    if (!controlledControls) {
      setInternalControls(next);
    }
    onChange?.(next);
  };

  const handleReset = () => {
    if (!controlledControls) {
      setInternalControls(defaultControls);
    }
    if (onReset) {
      onReset();
    } else {
      onChange?.(defaultControls);
    }
  };

  const activeLayerCount = (
    ['heatIsland', 'treeCanopy', 'sensors'] as const
  ).filter((id) => activeControls[id].visible).length;

  const isModified = (['heatIsland', 'treeCanopy', 'sensors'] as const).some(
    (id) =>
      activeControls[id].visible !== defaultControls[id].visible ||
      Math.abs(activeControls[id].opacity - defaultControls[id].opacity) > 0.01,
  );

  return (
    <TooltipProvider>
      <Card
        size="sm"
        className={`w-[308px] max-w-[calc(100vw-2rem)] gap-0 rounded-lg border border-slate-200 bg-white/95 py-0 shadow-md ring-0 backdrop-blur-xs ${className ?? ''}`}
      >
        <Collapsible open={open} onOpenChange={setOpen}>
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-slate-200 px-3.5 py-2.5">
            <div className="min-w-0">
              <CardTitle className="text-xs font-semibold tracking-tight text-slate-900">
                {title}
              </CardTitle>
              <div className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500">
                {subtitle ?? `${activeLayerCount}/3 layers visible`}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {isModified && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  onClick={handleReset}
                  aria-label="Reset layer visibility and opacity"
                  title="Reset layers"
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
              {/* 1. Heat Island Layer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Heat Island Layer
                    </span>
                    <Popover>
                      <PopoverTrigger
                        aria-label="Heat Island layer methodology & source origin"
                        className="inline-flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                      >
                        <Info className="h-3 w-3" />
                      </PopoverTrigger>
                      <PopoverContent side="right" className="w-72 space-y-2">
                        <div className="font-semibold text-slate-900">
                          Thermal Data Methodology (Landsat 8/9 Collection 2 / ACS)
                        </div>
                        <p className="text-slate-600 leading-relaxed text-[11px]">
                          Surface temperature evidence mapped across census tracts from Landsat 8/9 Collection 2 thermal infrared (TIRS) surface-temperature scenes, combined with the American Community Survey (ACS) Heat Vulnerability Index (HVI).
                        </p>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <Switch
                    size="sm"
                    checked={activeControls.heatIsland.visible}
                    onCheckedChange={(checked) =>
                      updateLayer('heatIsland', { visible: checked })
                    }
                    aria-label="Toggle Heat Island layer"
                  />
                </div>

                <div>
                  <div
                    className="h-2 w-full rounded-xs transition-opacity"
                    style={{
                      opacity: activeControls.heatIsland.visible
                        ? activeControls.heatIsland.opacity
                        : 0.25,
                      background:
                        'linear-gradient(90deg, #0D9488 0%, #38BDF8 28%, #F59E0B 55%, #EA580C 78%, #DC2626 100%)',
                    }}
                  />
                  <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
                    <span>{heatRangeLabels?.cool ?? 'Cool (-2°C)'}</span>
                    <span>{heatRangeLabels?.base ?? 'Baseline'}</span>
                    <span>{heatRangeLabels?.severe ?? 'Severe (+5°C)'}</span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Layer Opacity</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {Math.round(activeControls.heatIsland.opacity * 100)}%
                    </span>
                  </div>
                  <Slider
                    aria-label="Heat Island layer opacity"
                    min={0}
                    max={100}
                    step={5}
                    disabled={!activeControls.heatIsland.visible}
                    value={[Math.round(activeControls.heatIsland.opacity * 100)]}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      updateLayer('heatIsland', { opacity: next / 100 });
                    }}
                  />
                </div>
              </div>

              <Separator />

              {/* 2. Tree Canopy Layer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Tree Canopy Layer
                    </span>
                    <Popover>
                      <PopoverTrigger
                        aria-label="Tree Canopy layer methodology & source origin"
                        className="inline-flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                      >
                        <Info className="h-3 w-3" />
                      </PopoverTrigger>
                      <PopoverContent side="right" className="w-72 space-y-2">
                        <div className="font-semibold text-slate-900">
                          Canopy Shade &amp; Parkland (NAIP / LiDAR)
                        </div>
                        <p className="text-slate-600 leading-relaxed text-[11px]">
                          Derived from USDA National Agriculture Imagery Program (NAIP) high-resolution orthoimagery and airborne LiDAR canopy height models, quantifying fractional vegetative shade and cooling evapotranspiration potential.
                        </p>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <Switch
                    size="sm"
                    checked={activeControls.treeCanopy.visible}
                    onCheckedChange={(checked) =>
                      updateLayer('treeCanopy', { visible: checked })
                    }
                    aria-label="Toggle Tree Canopy layer"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px] text-slate-700">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-600"
                      style={{
                        opacity: activeControls.treeCanopy.visible
                          ? activeControls.treeCanopy.opacity
                          : 0.3,
                      }}
                    />
                    <span className="truncate font-mono tabular-nums">
                      ≥22%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-teal-400"
                      style={{
                        opacity: activeControls.treeCanopy.visible
                          ? activeControls.treeCanopy.opacity
                          : 0.3,
                      }}
                    />
                    <span className="truncate font-mono tabular-nums">
                      13–21%
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400"
                      style={{
                        opacity: activeControls.treeCanopy.visible
                          ? activeControls.treeCanopy.opacity
                          : 0.3,
                      }}
                    />
                    <span className="truncate font-mono tabular-nums">
                      &lt;13%
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Layer Opacity</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {Math.round(activeControls.treeCanopy.opacity * 100)}%
                    </span>
                  </div>
                  <Slider
                    aria-label="Tree Canopy layer opacity"
                    min={0}
                    max={100}
                    step={5}
                    disabled={!activeControls.treeCanopy.visible}
                    value={[Math.round(activeControls.treeCanopy.opacity * 100)]}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      updateLayer('treeCanopy', { opacity: next / 100 });
                    }}
                  />
                </div>
              </div>

              <Separator />

              {/* 3. Sensor Layer */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-900">
                      Sensor Network
                    </span>
                    <Popover>
                      <PopoverTrigger
                        aria-label="Sensor Network methodology & source origin"
                        className="inline-flex cursor-pointer items-center text-slate-400 hover:text-slate-700"
                      >
                        <Info className="h-3 w-3" />
                      </PopoverTrigger>
                      <PopoverContent side="right" className="w-72 space-y-2">
                        <div className="font-semibold text-slate-900">
                          Sensor Architecture (LoRaWAN / IoT)
                        </div>
                        <p className="text-slate-600 leading-relaxed text-[11px]">
                          Real-time telemetry streamed from community-deployed LoRaWAN microclimate sensor nodes and municipal weather stations, monitoring ambient air temperature, relative humidity, and urban heat island intensity.
                        </p>
                      </PopoverContent>
                    </Popover>
                  </div>
                  <Switch
                    size="sm"
                    checked={activeControls.sensors.visible}
                    onCheckedChange={(checked) =>
                      updateLayer('sensors', { visible: checked })
                    }
                    aria-label="Toggle Sensor Network layer"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-700">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full border border-white bg-blue-700 shadow-2xs"
                      style={{
                        opacity: activeControls.sensors.visible
                          ? activeControls.sensors.opacity
                          : 0.3,
                      }}
                    />
                    <span>Community IoT</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full border border-white bg-slate-900 shadow-2xs"
                      style={{
                        opacity: activeControls.sensors.visible
                          ? activeControls.sensors.opacity
                          : 0.3,
                      }}
                    />
                    <span>Municipal</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full border border-white bg-amber-600 shadow-2xs"
                      style={{
                        opacity: activeControls.sensors.visible
                          ? activeControls.sensors.opacity
                          : 0.3,
                      }}
                    />
                    <span>Service</span>
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Layer Opacity</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {Math.round(activeControls.sensors.opacity * 100)}%
                    </span>
                  </div>
                  <Slider
                    aria-label="Sensor Network layer opacity"
                    min={0}
                    max={100}
                    step={5}
                    disabled={!activeControls.sensors.visible}
                    value={[Math.round(activeControls.sensors.opacity * 100)]}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      updateLayer('sensors', { opacity: next / 100 });
                    }}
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
