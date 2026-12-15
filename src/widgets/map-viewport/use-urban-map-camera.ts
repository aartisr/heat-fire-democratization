import type { Geometry } from 'geojson';
import { useCallback, useEffect, useRef } from 'react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { CityProfile, NeighborhoodTract } from '../../shared/schemas/heat.ts';
import { geometryBounds } from '../../shared/lib/geo.ts';
import { buildCityBoundaryGeoJson } from './map-geojson-builders.ts';
import { buildMapFitRequest, type MapBounds } from '../../shared/map/map-contracts.ts';

interface CameraRef {
  current: MapLibreMap | null;
}

interface ContainerRef {
  current: HTMLDivElement | null;
}

export function useUrbanMapCamera({
  mapRef,
  containerRef,
  mapReady,
  city,
  tracts,
  authoritativeBoundary,
  mapExtrusion3D,
  showInteractiveLegend,
  isFullscreen,
}: {
  mapRef: CameraRef;
  containerRef: ContainerRef;
  mapReady: boolean;
  city: CityProfile;
  tracts: NeighborhoodTract[];
  authoritativeBoundary?: Geometry;
  mapExtrusion3D: boolean;
  showInteractiveLegend: boolean;
  isFullscreen: boolean;
}) {
  const lastFitKeyRef = useRef<string | null>(null);

  const fitCityToBounds = useCallback((duration = 650) => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const boundary = buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary)
      .features[0]?.geometry;
    const bounds = boundary ? geometryBounds(boundary) : null;
    if (!bounds) return;

    const mapWidth = containerRef.current?.clientWidth ?? 1024;
    const leftPadding = showInteractiveLegend
      ? Math.min(360, Math.max(24, mapWidth * 0.34))
      : 32;

    map.stop();
    const fitRequest = buildMapFitRequest({
      bounds: bounds as MapBounds,
      padding: { top: 52, right: 32, bottom: 48, left: leftPadding },
      maxZoom: 13,
      duration,
      essential: true,
    });
    map.fitBounds(fitRequest.bounds, fitRequest);
    map.once('moveend', () => {
      if (!mapRef.current) return;
      map.easeTo({
        pitch: mapExtrusion3D ? city.pitch : 0,
        bearing: mapExtrusion3D ? city.bearing : 0,
        duration: 220,
        essential: true,
      });
    });
  }, [authoritativeBoundary, city, containerRef, mapExtrusion3D, mapReady, mapRef, showInteractiveLegend, tracts]);

  useEffect(() => {
    if (!mapReady) return;
    const frame = requestAnimationFrame(() => {
      mapRef.current?.resize();
      fitCityToBounds(350);
    });
    return () => cancelAnimationFrame(frame);
    // Refit only for a focus-mode transition, not every data refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen, mapReady]);

  useEffect(() => {
    if (!mapReady) return;
    const fitKey = `${city.id}:${authoritativeBoundary ? 'official' : 'fallback'}`;
    if (lastFitKeyRef.current === fitKey) return;
    lastFitKeyRef.current = fitKey;
    fitCityToBounds();
  }, [authoritativeBoundary, city.id, fitCityToBounds, mapReady]);

  return { fitCityToBounds };
}
