import { MapboxOverlay } from '@deck.gl/mapbox';
import { AttributionControl, Map as MapLibreMap, type IControl, type StyleSpecification } from 'maplibre-gl';
import type { FeatureCollection } from 'geojson';
import { useEffect, type RefObject } from 'react';
import type { CivicCartographyFeature } from '../../shared/schemas/heat.ts';
import type { GeoLayerControls } from './LayerLegend.tsx';
import { MapOrientationControl } from './MapControl.tsx';

export function useGeoMapInstance({
  containerRef,
  mapRef,
  overlayRef,
  center,
  zoom,
  pitch,
  bearing,
  cartography,
  tractsGeoJson,
  canopyGeoJson,
  sensorsGeoJson,
  reportsGeoJson,
  interactiveGeoJsonLayers,
  createStyle,
  onMapReady,
  onMapError,
  setMapReady,
  setHeatmapError,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  mapRef: RefObject<MapLibreMap | null>;
  overlayRef: RefObject<MapboxOverlay | null>;
  center: [number, number]; zoom: number; pitch: number; bearing: number;
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: GeoJSON.FeatureCollection;
  canopyGeoJson?: GeoJSON.FeatureCollection;
  sensorsGeoJson?: GeoJSON.FeatureCollection;
  reportsGeoJson?: GeoJSON.FeatureCollection;
  interactiveGeoJsonLayers: boolean;
  createStyle: (options: { center: [number, number]; cartography?: CivicCartographyFeature[]; tractsGeoJson?: FeatureCollection; canopyGeoJson?: FeatureCollection; sensorsGeoJson?: FeatureCollection; reportsGeoJson?: FeatureCollection; showGeoJsonLayers?: boolean }) => StyleSpecification;
  onMapReady: RefObject<((map: MapLibreMap) => void) | undefined>;
  onMapError: RefObject<((error: Error) => void) | undefined>;
  setMapReady: (ready: boolean) => void;
  setHeatmapError: (error: boolean) => void;
}) {
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new MapLibreMap({
      container: containerRef.current,
      style: createStyle({ center, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson, showGeoJsonLayers: interactiveGeoJsonLayers }),
      center, zoom, pitch, bearing, attributionControl: false,
    });
    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
      onError: (error) => { if (!error.message.includes('maxTextureDimension2D')) setHeatmapError(true); },
    });
    overlayRef.current = overlay;
    map.addControl(new MapOrientationControl({ defaultPitch: pitch }) as unknown as IControl, 'top-right');
    map.addControl(new AttributionControl({ compact: true, customAttribution: 'Civic GeoJSON · Landsat 8/9 Collection 2 · NASA ECOSTRESS · ACS' }), 'bottom-right');

    let readyNotified = false;
    let overlayAttached = false;
    const markReady = () => {
      if (!overlayAttached) { map.addControl(overlay as unknown as IControl); overlayAttached = true; }
      if (readyNotified) return;
      readyNotified = true;
      setMapReady(true);
      onMapReady.current?.(map);
    };
    map.once('style.load', markReady);
    map.once('load', markReady);
    if (map.isStyleLoaded()) markReady();
    map.on('error', (event) => {
      if (map.isStyleLoaded() && !readyNotified) markReady();
      if (event.error instanceof Error) onMapError.current?.(event.error);
    });
    mapRef.current = map;
    return () => { setMapReady(false); overlayRef.current = null; map.remove(); mapRef.current = null; };
    // Inputs are intentionally captured once: callers update GeoJSON sources after initialization.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
