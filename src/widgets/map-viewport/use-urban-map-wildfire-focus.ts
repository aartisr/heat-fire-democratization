import { useCallback, type RefObject } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { WildfireEvent } from '../../shared/schemas/heat.ts';

export function useUrbanMapWildfireFocus(mapRef: RefObject<MapLibreMap | null>) {
  return useCallback((event: WildfireEvent) => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [event.lng, event.lat],
      zoom: Math.max(map.getZoom(), 12.2),
      duration: 650,
      essential: true,
    });
  }, [mapRef]);
}
