import type { MapboxOverlay } from '@deck.gl/mapbox';
import type { Layer } from '@deck.gl/core';
import { useEffect, useMemo, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type {
  CitizenReport,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
  WildfireEvent,
} from '../../shared/schemas/heat.ts';
import {
  defaultMapLayerRegistry,
  type MapHoverPayload,
} from '../../features/map-layers/plugin-registry.ts';

interface UseUrbanMapDeckLayersOptions {
  overlayRef: RefObject<MapboxOverlay | null>;
  mapReady: boolean;
  useNativeFallback: boolean;
  setUseNativeFallback: Dispatch<SetStateAction<boolean>>;
  effectiveVisibility: Record<string, boolean>;
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  wildfires: WildfireEvent[];
  selectedTractId: string | null;
  hoveredTractId: string | null;
  mapExtrusion3D: boolean;
  layerOpacity: number;
  minHviFilter: number;
  sensorTypeFilter: 'all' | 'community_iot' | 'municipal_station';
  projectedTempByTractId?: Map<string, number>;
  pickPinOnMapMode: boolean;
  selectTract: (id: string) => void;
  setHoverPayload: Dispatch<SetStateAction<MapHoverPayload | null>>;
  setHoveredTract: (id: string | null) => void;
}

/** Builds registry layers and owns the optional deck.gl overlay update path. */
export function useUrbanMapDeckLayers({
  overlayRef,
  mapReady,
  useNativeFallback,
  setUseNativeFallback,
  effectiveVisibility,
  city,
  tracts,
  sensors,
  reports,
  wildfires,
  selectedTractId,
  hoveredTractId,
  mapExtrusion3D,
  layerOpacity,
  minHviFilter,
  sensorTypeFilter,
  projectedTempByTractId,
  pickPinOnMapMode,
  selectTract,
  setHoverPayload,
  setHoveredTract,
}: UseUrbanMapDeckLayersOptions) {
  const deckLayers = useMemo<Layer[]>(
    () =>
      defaultMapLayerRegistry.buildActiveLayers(effectiveVisibility, {
        city,
        tracts,
        sensors,
        reports,
        wildfires,
        selectedTractId,
        hoveredTractId,
        extrude3D: mapExtrusion3D,
        layerOpacity,
        minHviFilter,
        sensorTypeFilter,
        projectedTempByTractId,
        onSelectTract: (id) => {
          if (!pickPinOnMapMode) selectTract(id);
        },
        onHoverChange: (payload) => {
          setHoverPayload(payload);
          setHoveredTract(payload?.kind === 'tract' ? payload.data.id : null);
        },
      }),
    [
      effectiveVisibility, city, tracts, sensors, reports, wildfires,
      selectedTractId, hoveredTractId, mapExtrusion3D, layerOpacity,
      minHviFilter, sensorTypeFilter, projectedTempByTractId, pickPinOnMapMode,
      selectTract, setHoverPayload, setHoveredTract,
    ],
  );

  useEffect(() => {
    if (!mapReady || !overlayRef.current || useNativeFallback) return;
    try {
      overlayRef.current.setProps({ layers: deckLayers });
    } catch {
      setUseNativeFallback(true);
    }
  }, [mapReady, overlayRef, deckLayers, useNativeFallback, setUseNativeFallback]);
}
