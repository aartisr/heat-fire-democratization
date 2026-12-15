import { useEffect } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { MapCoordinate } from '../../shared/map/map-contracts.ts';

export function useGeoMapCameraSync({ map, mapReady, center, zoom, pitch, bearing }: { map: MapLibreMap | null; mapReady: boolean; center: MapCoordinate; zoom: number; pitch: number; bearing: number }) {
  useEffect(() => {
    if (!map || !mapReady) return;
    map.easeTo({ center, zoom, pitch, bearing, duration: 500 });
  }, [map, mapReady, center, zoom, pitch, bearing]);
}
