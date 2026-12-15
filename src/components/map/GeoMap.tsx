import { MapboxOverlay } from '@deck.gl/mapbox';
import type { FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import {
  Map as MapLibreMap,
  setWorkerUrl,
  type MapMouseEvent,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { type ReactNode, useRef, useState } from 'react';
import type {
  CitizenReport,
  CityAnalyticsSummary,
  CivicCartographyFeature,
  CityId,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';
import type { GeoLayerControls } from './layer-legend-model.ts';
import { MapOrientationControl } from './MapControl.tsx';
import { useGeoMapUrlState } from './use-geo-map-url-state.ts';
import { useGeoMapInstance } from './use-geo-map-instance.ts';
import { useGeoMapDataHydration } from './use-geo-map-data-hydration.ts';
import { useGeoMapSourceSync } from './use-geo-map-source-sync.ts';
import { useGeoMapLayerVisibility } from './use-geo-map-layer-visibility.ts';
import { useGeoMapCameraSync } from './use-geo-map-camera-sync.ts';
import { useGeoMapInteractions } from './use-geo-map-interactions.ts';
import { useGeoMapHeatmap } from './use-geo-map-heatmap.ts';
import { useGeoMapAnalytics } from './use-geo-map-analytics.ts';
import { GeoMapLegendOverlay } from './GeoMapLegendOverlay.tsx';
import { buildGeoMapLegendMetadata } from './geo-map-legend-model.ts';
import { useGeoMapLayerControls } from './use-geo-map-layer-controls.ts';
import {
  buildCartographyGeoJson,
  buildCivicGridGeoJson,
  extractHotspotsFromTractsGeoJson,
  reportsToGeoJson,
  sensorsToGeoJson,
  tractsToCanopyGeoJson,
  tractsToGeoJson,
} from './geo-map-builders.ts';
import {
  createLightCivicCartographyStyle,
  EMPTY_FEATURE_COLLECTION,
  LIGHT_CIVIC_STYLE_NAME,
} from './geo-map-style.ts';

export {
  buildCartographyGeoJson,
  buildCivicGridGeoJson,
  extractHotspotsFromTractsGeoJson,
  reportsToGeoJson,
  sensorsToGeoJson,
  tractsToCanopyGeoJson,
  tractsToGeoJson,
} from './geo-map-builders.ts';
export {
  createLightCivicCartographyStyle,
  EMPTY_FEATURE_COLLECTION,
  LIGHT_CIVIC_STYLE_NAME,
} from './geo-map-style.ts';

setWorkerUrl(maplibreWorkerUrl);

export interface GeoMapProps {
  center?: [number, number];
  zoom?: number;
  pitch?: number;
  bearing?: number;
  cityId?: CityId;
  analytics?: CityAnalyticsSummary;
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  canopyGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  interactiveGeoJsonLayers?: boolean;
  enableDeckHeatmap?: boolean;
  showLayerLegend?: boolean;
  legendPosition?: 'bottom-left' | 'top-left' | 'bottom-right' | 'top-right';
  layerControls?: GeoLayerControls;
  onLayerControlsChange?: (controls: GeoLayerControls) => void;
  className?: string;
  onMapReady?: (map: MapLibreMap) => void;
  onMapError?: (error: Error) => void;
  onMapClick?: (event: MapMouseEvent) => void;
  onSelectTract?: (tractId: string) => void;
  children?: ReactNode;
}

export function GeoMap({
  center = [-112.074, 33.448],
  zoom = 11.1,
  pitch = 38,
  bearing = -10,
  cityId,
  analytics,
  cartography,
  tractsGeoJson,
  canopyGeoJson,
  sensorsGeoJson,
  reportsGeoJson,
  interactiveGeoJsonLayers = true,
  enableDeckHeatmap = true,
  showLayerLegend = true,
  legendPosition = 'bottom-left',
  layerControls: controlledLayerControls,
  onLayerControlsChange,
  className = 'relative h-full w-full overflow-hidden bg-slate-100',
  onMapReady,
  onMapError,
  onMapClick,
  onSelectTract,
  children,
}: GeoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [heatmapError, setHeatmapError] = useState(false);
  const {
    activeControls: activeLayerControls,
    handleChange: handleLayerControlsChange,
    hydrateInternal,
  } =
    useGeoMapLayerControls(controlledLayerControls, onLayerControlsChange);

  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const onMapErrorRef = useRef(onMapError);
  onMapErrorRef.current = onMapError;

  const effectiveAnalytics = useGeoMapAnalytics({ cityId, provided: analytics, onError: onMapErrorRef });

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const onSelectTractRef = useRef(onSelectTract);
  onSelectTractRef.current = onSelectTract;

  useGeoMapUrlState({
    map: mapRef.current,
    mapReady,
    cityId,
    layerControls: activeLayerControls,
    controlled: Boolean(controlledLayerControls),
    onInitialLayerControls: hydrateInternal,
  });

  useGeoMapInstance({ containerRef, mapRef, overlayRef, center, zoom, pitch, bearing, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson, interactiveGeoJsonLayers, createStyle: createLightCivicCartographyStyle, onMapReady: onMapReadyRef, onMapError: onMapErrorRef, setMapReady, setHeatmapError });

  useGeoMapDataHydration({ map: mapRef.current, mapReady, cityId, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson, onError: onMapErrorRef });

  useGeoMapSourceSync({ map: mapRef.current, mapReady, center, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson });

  useGeoMapLayerVisibility({ map: mapRef.current, mapReady, interactive: interactiveGeoJsonLayers, controls: activeLayerControls });

  useGeoMapCameraSync({ map: mapRef.current, mapReady, center, zoom, pitch, bearing });
  useGeoMapInteractions({ map: mapRef.current, mapReady, onMapClick: onMapClickRef, onSelectTract: onSelectTractRef });

  useGeoMapHeatmap({ overlay: overlayRef.current, mapReady, analytics: effectiveAnalytics, tractsGeoJson, interactive: interactiveGeoJsonLayers, heatVisible: activeLayerControls.heatIsland.visible && !heatmapError, enabled: enableDeckHeatmap, opacity: activeLayerControls.heatIsland.opacity, onError: (error) => onMapErrorRef.current?.(error) });

  const { heatRangeLabels, subtitle: legendSubtitle } = buildGeoMapLegendMetadata(effectiveAnalytics);

  return (
    <div className={className}>
      <div ref={containerRef} className="h-full w-full" />
      {showLayerLegend && (
        <GeoMapLegendOverlay position={legendPosition} controls={activeLayerControls} onChange={handleLayerControlsChange} subtitle={legendSubtitle} heatRangeLabels={heatRangeLabels} />
      )}
      {children}
    </div>
  );
}
