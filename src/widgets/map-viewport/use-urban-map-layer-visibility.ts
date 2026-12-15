import { useEffect, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { isMapLayerVisible, type MapLayerVisibility } from '../../shared/map/map-contracts.ts';

interface UseUrbanMapLayerVisibilityOptions {
  mapRef: RefObject<MapLibreMap | null>;
  mapReady: boolean;
  useNativeFallback: boolean;
  effectiveVisibility: MapLayerVisibility;
  layerOpacity: number;
}

/** Keeps native fallback layers aligned with the shared layer registry state. */
export function useUrbanMapLayerVisibility({
  mapRef,
  mapReady,
  useNativeFallback,
  effectiveVisibility,
  layerOpacity,
}: UseUrbanMapLayerVisibilityOptions) {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const setVisibility = (layerId: string, visible: boolean) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visible ? 'visible' : 'none');
      }
    };
    const setFallbackVisibility = (layerId: string, visible: boolean) => {
      setVisibility(layerId, useNativeFallback && visible);
    };

    const boundaryVisible = isMapLayerVisible(effectiveVisibility, 'city-boundary');
    const censusVisible = isMapLayerVisible(effectiveVisibility, 'census-tracts');
    setVisibility('city-boundary-fill', boundaryVisible);
    setVisibility('city-boundary-line', boundaryVisible);
    setVisibility('census-tracts-fill', censusVisible);
    setVisibility('census-tracts-line', censusVisible);
    setVisibility('landsat-thermal-fill', isMapLayerVisible(effectiveVisibility, 'landsat-thermal'));
    setVisibility('ecostress-thermal-fill', isMapLayerVisible(effectiveVisibility, 'ecostress-thermal'));
    setVisibility('thermal-comparison-fill', isMapLayerVisible(effectiveVisibility, 'thermal-comparison'));

    if (map.getLayer('census-tracts-line') && map.getLayer('landsat-thermal-fill')) {
      map.moveLayer('census-tracts-line');
    }

    setFallbackVisibility('fallback-tracts-fill', isMapLayerVisible(effectiveVisibility, 'thermal-polygons'));
    if (map.getLayer('fallback-tracts-fill')) {
      map.setPaintProperty('fallback-tracts-fill', 'fill-opacity', layerOpacity);
    }
    setFallbackVisibility('fallback-sensors-circle', isMapLayerVisible(effectiveVisibility, 'sensor-grid'));
    setFallbackVisibility('fallback-reports-circle', isMapLayerVisible(effectiveVisibility, 'citizen-reports'));
  }, [mapRef, mapReady, useNativeFallback, effectiveVisibility, layerOpacity]);
}
