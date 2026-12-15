import { ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { LayerLegendSection } from './LayerLegendSection.tsx';
import {
  countVisibleGeoLayers,
  DEFAULT_GEO_LAYER_CONTROLS,
  hasModifiedGeoLayerControls,
  updateGeoLayerControls,
  type GeoLayerControls,
  type GeoLayerId,
  type LayerControlState,
} from './layer-legend-model.ts';

export type { GeoLayerControls, GeoLayerId, LayerControlState } from './layer-legend-model.ts';
export { DEFAULT_GEO_LAYER_CONTROLS } from './layer-legend-model.ts';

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
    const next = updateGeoLayerControls(activeControls, layerId, patch);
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

  const activeLayerCount = countVisibleGeoLayers(activeControls);
  const isModified = hasModifiedGeoLayerControls(activeControls, defaultControls);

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
              <LayerLegendSection
                title="Heat Island Layer"
                infoTitle="Thermal Data Methodology (Landsat 8/9 Collection 2 / ACS)"
                infoDescription="Surface temperature evidence mapped across census tracts from Landsat 8/9 Collection 2 thermal infrared (TIRS) surface-temperature scenes, combined with the American Community Survey (ACS) Heat Vulnerability Index (HVI)."
                visible={activeControls.heatIsland.visible}
                opacity={activeControls.heatIsland.opacity}
                onVisibleChange={(visible) => updateLayer('heatIsland', { visible })}
                onOpacityChange={(opacity) => updateLayer('heatIsland', { opacity })}
              >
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

              </LayerLegendSection>

              <Separator />

              {/* 2. Tree Canopy Layer */}
              <LayerLegendSection
                title="Tree Canopy Layer"
                infoTitle="Canopy Shade & Parkland (NAIP / LiDAR)"
                infoDescription="Derived from USDA National Agriculture Imagery Program (NAIP) high-resolution orthoimagery and airborne LiDAR canopy height models, quantifying fractional vegetative shade and cooling evapotranspiration potential."
                visible={activeControls.treeCanopy.visible}
                opacity={activeControls.treeCanopy.opacity}
                onVisibleChange={(visible) => updateLayer('treeCanopy', { visible })}
                onOpacityChange={(opacity) => updateLayer('treeCanopy', { opacity })}
              >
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

              </LayerLegendSection>

              <Separator />

              {/* 3. Sensor Layer */}
              <LayerLegendSection
                title="Sensor Network"
                infoTitle="Sensor Architecture (LoRaWAN / IoT)"
                infoDescription="Real-time telemetry streamed from community-deployed LoRaWAN microclimate sensor nodes and municipal weather stations, monitoring ambient air temperature, relative humidity, and urban heat island intensity."
                visible={activeControls.sensors.visible}
                opacity={activeControls.sensors.opacity}
                onVisibleChange={(visible) => updateLayer('sensors', { visible })}
                onOpacityChange={(opacity) => updateLayer('sensors', { opacity })}
              >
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

              </LayerLegendSection>
            </CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    </TooltipProvider>
  );
}
