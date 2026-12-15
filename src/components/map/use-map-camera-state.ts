import type { Map as MapLibreMap } from 'maplibre-gl';
import { useCallback, useEffect, useState } from 'react';

export function useMapCameraState(map: MapLibreMap | null | undefined, defaults: { zoom?: number; bearing?: number }) {
  const [zoom, setZoom] = useState(defaults.zoom ?? 11.1);
  const [bearing, setBearing] = useState(defaults.bearing ?? 0);
  const [pitch, setPitch] = useState(0);
  const [canZoomIn, setCanZoomIn] = useState(true);
  const [canZoomOut, setCanZoomOut] = useState(true);

  const syncCameraState = useCallback(() => {
    if (!map) return;
    try {
      const currentZoom = map.getZoom();
      setZoom(Number(currentZoom.toFixed(1)));
      setBearing(Math.round(map.getBearing()));
      setPitch(Math.round(map.getPitch()));
      setCanZoomIn(currentZoom < map.getMaxZoom());
      setCanZoomOut(currentZoom > map.getMinZoom());
    } catch {
      // Ignore updates from a map being disposed.
    }
  }, [map]);

  useEffect(() => {
    if (!map) return;
    syncCameraState();
    map.on('zoom', syncCameraState);
    map.on('rotate', syncCameraState);
    map.on('pitch', syncCameraState);
    map.on('move', syncCameraState);
    return () => {
      map.off('zoom', syncCameraState);
      map.off('rotate', syncCameraState);
      map.off('pitch', syncCameraState);
      map.off('move', syncCameraState);
    };
  }, [map, syncCameraState]);

  return { zoom, bearing, pitch, canZoomIn, canZoomOut };
}
