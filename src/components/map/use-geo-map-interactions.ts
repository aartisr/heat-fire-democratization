import { useEffect, type RefObject } from 'react';
import type { Map as MapLibreMap, MapLayerMouseEvent, MapMouseEvent } from 'maplibre-gl';

export function useGeoMapInteractions({ map, mapReady, onMapClick, onSelectTract }: { map: MapLibreMap | null; mapReady: boolean; onMapClick: RefObject<((event: MapMouseEvent) => void) | undefined>; onSelectTract: RefObject<((tractId: string) => void) | undefined> }) {
  useEffect(() => {
    if (!map || !mapReady) return;
    const handleTractClick = (event: MapLayerMouseEvent) => {
      const featureId = event.features?.[0]?.properties?.id;
      if (typeof featureId === 'string') onSelectTract.current?.(featureId);
    };
    const handleEnter = () => { map.getCanvas().style.cursor = 'pointer'; };
    const handleLeave = () => { map.getCanvas().style.cursor = ''; };
    const handleMapClick = (event: MapMouseEvent) => onMapClick.current?.(event);
    map.on('click', 'api-tracts-fill', handleTractClick);
    map.on('mouseenter', 'api-tracts-fill', handleEnter);
    map.on('mouseleave', 'api-tracts-fill', handleLeave);
    map.on('click', handleMapClick);
    return () => {
      map.off('click', 'api-tracts-fill', handleTractClick);
      map.off('mouseenter', 'api-tracts-fill', handleEnter);
      map.off('mouseleave', 'api-tracts-fill', handleLeave);
      map.off('click', handleMapClick);
      map.getCanvas().style.cursor = '';
    };
  }, [map, mapReady, onMapClick, onSelectTract]);
}
