import { useEffect, useRef, type RefObject } from 'react';
import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';
import type { MapPopupAnchor } from '../../shared/map/map-contracts.ts';

export interface OfficialMapHover extends MapPopupAnchor {
  properties: Record<string, unknown>;
}

interface UseUrbanMapInteractionsOptions {
  mapRef: RefObject<MapLibreMap | null>;
  mapReady: boolean;
  mapExtrusion3D: boolean;
  cityPitch: number;
  cityBearing: number;
  selectedTractId: string | null;
  tracts: NeighborhoodTract[];
  pickPinOnMapMode: boolean;
  useNativeFallback: boolean;
  effectiveVisibility: Record<string, boolean>;
  selectTract: (id: string) => void;
  setDraftPinCoords: (coords: [number, number]) => void;
  setPickPinOnMapMode: (enabled: boolean) => void;
  setOfficialHover: (hover: OfficialMapHover | null) => void;
}

/** Owns imperative map interactions that connect UI state to MapLibre events. */
export function useUrbanMapInteractions({
  mapRef,
  mapReady,
  mapExtrusion3D,
  cityPitch,
  cityBearing,
  selectedTractId,
  tracts,
  pickPinOnMapMode,
  useNativeFallback,
  effectiveVisibility,
  selectTract,
  setDraftPinCoords,
  setPickPinOnMapMode,
  setOfficialHover,
}: UseUrbanMapInteractionsOptions) {
  const previousExtrusion = useRef(mapExtrusion3D);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || previousExtrusion.current === mapExtrusion3D) return;
    previousExtrusion.current = mapExtrusion3D;
    map.easeTo({
      pitch: mapExtrusion3D ? cityPitch : 0,
      bearing: mapExtrusion3D ? cityBearing : 0,
      duration: 300,
    });
  }, [mapRef, mapReady, mapExtrusion3D, cityPitch, cityBearing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedTractId) return;
    const tract = tracts.find((candidate) => candidate.id === selectedTractId);
    if (!tract) return;
    map.flyTo({ center: tract.centroid, zoom: Math.max(map.getZoom(), 12.1), duration: 500 });
  }, [mapRef, mapReady, selectedTractId, tracts]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const handleClick = (event: MapMouseEvent) => {
      if (pickPinOnMapMode) {
        setDraftPinCoords([event.lngLat.lng, event.lngLat.lat]);
        setPickPinOnMapMode(false);
        return;
      }
      if (!useNativeFallback || !map.getLayer('fallback-tracts-fill')) return;
      const hit = map.queryRenderedFeatures(event.point, { layers: ['fallback-tracts-fill'] });
      const id = hit[0]?.properties?.id;
      if (typeof id === 'string') selectTract(id);
    };

    map.on('click', handleClick);
    map.getCanvas().style.cursor = pickPinOnMapMode ? 'crosshair' : '';
    return () => {
      map.off('click', handleClick);
      map.getCanvas().style.cursor = '';
    };
  }, [mapRef, mapReady, pickPinOnMapMode, useNativeFallback, selectTract, setDraftPinCoords, setPickPinOnMapMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const handleMove = (event: MapMouseEvent) => {
      const layers = [
        ['thermal-comparison', 'thermal-comparison-fill'],
        ['ecostress-thermal', 'ecostress-thermal-fill'],
        ['landsat-thermal', 'landsat-thermal-fill'],
        ['census-tracts', 'census-tracts-fill'],
      ]
        .filter(([id]) => effectiveVisibility[id] !== false)
        .map(([, layer]) => layer)
        .filter((layer) => Boolean(map.getLayer(layer)));
      if (layers.length === 0) {
        setOfficialHover(null);
        return;
      }
      const properties = map.queryRenderedFeatures(event.point, { layers })[0]?.properties as
        | Record<string, unknown>
        | undefined;
      setOfficialHover(properties ? { x: event.point.x, y: event.point.y, properties } : null);
    };

    map.on('mousemove', handleMove);
    return () => {
      map.off('mousemove', handleMove);
    };
  }, [mapRef, mapReady, effectiveVisibility, setOfficialHover]);
}
