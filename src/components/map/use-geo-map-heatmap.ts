import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import type { MapboxOverlay } from '@deck.gl/mapbox';
import { useEffect, useMemo } from 'react';
import type { CityAnalyticsSummary, NeighborhoodTract, ThermalHotspotPoint } from '../../shared/schemas/heat.ts';
import { extractHotspotsFromTractsGeoJson } from './geo-map-builders.ts';

export function useGeoMapHeatmap({ overlay, mapReady, analytics, tractsGeoJson, interactive, heatVisible, enabled, opacity, onError }: { overlay: MapboxOverlay | null; mapReady: boolean; analytics?: CityAnalyticsSummary | null; tractsGeoJson?: GeoJSON.FeatureCollection; interactive: boolean; heatVisible: boolean; enabled: boolean; opacity: number; onError: (error: Error) => void }) {
  const heatmapPoints = useMemo<ThermalHotspotPoint[]>(() => analytics?.thermalHotspots?.length ? analytics.thermalHotspots : extractHotspotsFromTractsGeoJson(tractsGeoJson), [analytics?.thermalHotspots, tractsGeoJson]);
  const visible = shouldShowGeoMapHeatmap({ interactive, heatVisible, enabled, pointCount: heatmapPoints.length });
  const layer = useMemo(() => visible ? new HeatmapLayer<ThermalHotspotPoint>({ id: 'heat-island-heatmap-layer', data: heatmapPoints, visible: true, opacity, getPosition: (point) => [point.lng, point.lat], getWeight: (point) => point.intensityWeight, radiusPixels: 78, intensity: 1.35, threshold: 0.05, colorRange: [[13, 148, 136, 90], [56, 189, 248, 135], [245, 158, 11, 175], [234, 88, 12, 205], [220, 38, 38, 225], [153, 27, 27, 245]], updateTriggers: { getPosition: [analytics?.cityId, heatmapPoints.length], getWeight: [analytics?.cityId, analytics?.minSurfaceTempC, analytics?.maxSurfaceTempC] } }) : null, [visible, heatmapPoints, opacity, analytics?.cityId, analytics?.minSurfaceTempC, analytics?.maxSurfaceTempC]);
  useEffect(() => { if (!overlay || !mapReady) return; try { overlay.setProps({ layers: layer ? [layer] : [] }); } catch (error) { if (error instanceof Error) onError(error); } }, [overlay, mapReady, layer, onError]);
  return { heatmapPoints, heatmapVisible: visible };
}

export function shouldShowGeoMapHeatmap({ interactive, heatVisible, enabled, pointCount }: { interactive: boolean; heatVisible: boolean; enabled: boolean; pointCount: number }) {
  return interactive && heatVisible && enabled && pointCount > 0;
}
