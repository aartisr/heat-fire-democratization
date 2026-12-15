import { useEffect } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { CityId } from '../../shared/schemas/heat.ts';
import type { GeoLayerControls } from './LayerLegend.tsx';

export function useGeoMapUrlState({
  map,
  mapReady,
  cityId,
  layerControls,
  controlled,
  onInitialLayerControls,
}: {
  map: MapLibreMap | null;
  mapReady: boolean;
  cityId?: CityId;
  layerControls: GeoLayerControls;
  controlled: boolean;
  onInitialLayerControls: (controls: GeoLayerControls) => void;
}) {
  useEffect(() => {
    if (typeof window === 'undefined' || controlled) return;
    try {
      const raw = new URLSearchParams(window.location.search).get('layers');
      if (!raw) return;
      onInitialLayerControls(parseGeoMapLayerControls(raw, layerControls));
    } catch {
      // Invalid URL state is intentionally ignored.
    }
  }, [controlled]);

  useEffect(() => {
    if (!map || !mapReady || typeof window === 'undefined') return;
    const updateUrlParams = () => {
      const params = new URLSearchParams(window.location.search);
      if (cityId) params.set('city', cityId);
      params.set('zoom', map.getZoom().toFixed(1));
      params.set('layers', JSON.stringify(layerControls));
      const query = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}`);
    };
    map.on('zoomend', updateUrlParams);
    map.on('moveend', updateUrlParams);
    updateUrlParams();
    return () => {
      map.off('zoomend', updateUrlParams);
      map.off('moveend', updateUrlParams);
    };
  }, [map, mapReady, cityId, layerControls]);
}

export function parseGeoMapLayerControls(raw: string | null, current: GeoLayerControls): GeoLayerControls {
  if (!raw) return current;
  try {
    const parsed = JSON.parse(raw) as Partial<GeoLayerControls>;
    return {
      heatIsland: parsed.heatIsland ?? current.heatIsland,
      treeCanopy: parsed.treeCanopy ?? current.treeCanopy,
      sensors: parsed.sensors ?? current.sensors,
    };
  } catch {
    return current;
  }
}
