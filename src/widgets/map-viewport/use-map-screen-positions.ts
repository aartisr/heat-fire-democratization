import { useEffect, useState } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { NeighborhoodTract, WildfireEvent } from '../../shared/schemas/heat.ts';

type ScreenPosition = { x: number; y: number };
interface MapRef { current: MapLibreMap | null }

export function useMapScreenPositions({
  mapRef,
  mapReady,
  wildfires,
  thermalWisps,
}: {
  mapRef: MapRef;
  mapReady: boolean;
  wildfires: WildfireEvent[];
  thermalWisps: NeighborhoodTract[];
}) {
  const [wildfirePositions, setWildfirePositions] = useState<Record<string, ScreenPosition>>({});
  const [thermalPositions, setThermalPositions] = useState<Record<string, ScreenPosition>>({});

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      setWildfirePositions(Object.fromEntries(
        wildfires.map((event) => {
          const point = map.project([event.lng, event.lat]);
          return [event.id, { x: point.x, y: point.y }];
        }),
      ));
      setThermalPositions(Object.fromEntries(
        thermalWisps.map((tract) => {
          const point = map.project(tract.centroid);
          return [tract.id, { x: point.x, y: point.y }];
        }),
      ));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    map.on('move', schedule);
    map.on('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      map.off('move', schedule);
      map.off('resize', schedule);
    };
  }, [mapReady, mapRef, thermalWisps, wildfires]);

  return { wildfirePositions, thermalPositions };
}
