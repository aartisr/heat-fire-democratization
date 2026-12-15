import { MapboxOverlay } from '@deck.gl/mapbox';
import {
  Map as MapLibreMap,
  setWorkerUrl,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { memo, useMemo, useRef, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { useCityMapEvidence } from '../../entities/city/api/use-city-map-evidence.ts';
import { getWildfireEventsForCity } from '../../shared/data/wildfire-events.ts';
import {
  type MapHoverPayload,
} from '../../features/map-layers/plugin-registry.ts';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';
import { useUrbanMapCamera } from './use-urban-map-camera.ts';
import { useMapScreenPositions } from './use-map-screen-positions.ts';
import { useUrbanMapSources } from './use-urban-map-sources.ts';
import { useUrbanMapLayerVisibility } from './use-urban-map-layer-visibility.ts';
import { useUrbanMapInteractions } from './use-urban-map-interactions.ts';
import { useUrbanMapDeckLayers } from './use-urban-map-deck-layers.ts';
import { UrbanMapScenarioOverlays } from './UrbanMapScenarioOverlays.tsx';
import { UrbanMapHoverCards } from './UrbanMapHoverCards.tsx';
import { UrbanMapControlsOverlay } from './UrbanMapControlsOverlay.tsx';
import { selectThermalWisps } from './urban-map-scenario-model.ts';
import { useUrbanMapWildfireFocus } from './use-urban-map-wildfire-focus.ts';
import { useUrbanMapFullscreen } from './use-urban-map-fullscreen.ts';
import { useUrbanMapInstance } from './use-urban-map-instance.ts';

setWorkerUrl(maplibreWorkerUrl);

export const UrbanHeatMap = memo(function UrbanHeatMap({
  city,
  tracts,
  sensors,
  reports,
  cartography,
  projectedTempByTractId,
  visibleOverride,
  showInteractiveLegend = true,
}: {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  cartography: CivicCartographyFeature[];
  projectedTempByTractId?: Map<string, number>;
  visibleOverride?: Record<string, boolean>;
  showInteractiveLegend?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [useNativeFallback, setUseNativeFallback] = useState(false);
  const [hoverPayload, setHoverPayload] = useState<MapHoverPayload | null>(
    null,
  );
  const [wildfirePanelOpen, setWildfirePanelOpen] = useState(false);
  const [officialHover, setOfficialHover] = useState<{
    x: number;
    y: number;
    properties: Record<string, unknown>;
  } | null>(null);
  const {
    boundary: authoritativeBoundary,
    tracts: officialTracts,
    landsat: landsatThermal,
    ecostress: ecostressThermal,
    thermalComparison,
  } = useCityMapEvidence(city.id);

  useUrbanMapSources({
    mapRef,
    mapReady,
    city,
    cartography,
    tracts,
    sensors,
    reports,
    projectedTempByTractId,
    authoritativeBoundary,
    officialTracts,
    landsatThermal,
    ecostressThermal,
    thermalComparison,
  });

  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const hoveredTractId = useAtlasStore((s) => s.hoveredTractId);
  const visibleLayerIds = useAtlasStore((s) => s.visibleLayerIds);
  const layerOpacity = useAtlasStore((s) => s.layerOpacity);
  const minHviFilter = useAtlasStore((s) => s.minHviFilter);
  const sensorTypeFilter = useAtlasStore((s) => s.sensorTypeFilter);
  const mapExtrusion3D = useAtlasStore((s) => s.mapExtrusion3D);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const pickPinOnMapMode = useAtlasStore((s) => s.pickPinOnMapMode);

  const { isFullscreen, setIsFullscreen } = useUrbanMapFullscreen();

  const selectTract = useAtlasStore((s) => s.selectTract);
  const setHoveredTract = useAtlasStore((s) => s.setHoveredTract);
  const setDraftPinCoords = useAtlasStore((s) => s.setDraftPinCoords);
  const setPickPinOnMapMode = useAtlasStore((s) => s.setPickPinOnMapMode);

  const effectiveVisibility = visibleOverride ?? visibleLayerIds;

  const { fitCityToBounds } = useUrbanMapCamera({
    mapRef,
    containerRef,
    mapReady,
    city,
    tracts,
    authoritativeBoundary,
    mapExtrusion3D,
    showInteractiveLegend,
    isFullscreen,
  });
  const wildfires = useMemo(() => getWildfireEventsForCity(city.id), [city.id]);
  const thermalWisps = useMemo(() => selectThermalWisps(tracts, city.baselineMeanTempC), [city.baselineMeanTempC, tracts]);
  const focusWildfire = useUrbanMapWildfireFocus(mapRef);

  const {
    wildfirePositions: wildfireScreenPositions,
    thermalPositions: thermalScreenPositions,
  } = useMapScreenPositions({ mapRef, mapReady, wildfires, thermalWisps });

  useUrbanMapInstance({ containerRef, mapRef, overlayRef, city, tracts, sensors, reports, cartography, projectedTempByTractId, authoritativeBoundary, officialTracts, landsatThermal, ecostressThermal, thermalComparison, mapExtrusion3D, setMapReady, setUseNativeFallback });

  useUrbanMapLayerVisibility({
    mapRef,
    mapReady,
    useNativeFallback,
    effectiveVisibility,
    layerOpacity,
  });

  useUrbanMapInteractions({
    mapRef,
    mapReady,
    mapExtrusion3D,
    cityPitch: city.pitch,
    cityBearing: city.bearing,
    selectedTractId,
    tracts,
    pickPinOnMapMode,
    useNativeFallback,
    effectiveVisibility,
    selectTract,
    setDraftPinCoords,
    setPickPinOnMapMode,
    setOfficialHover,
  });

  useUrbanMapDeckLayers({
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
  });

  const maxHoverLeft = Math.max(
    16,
    (containerRef.current?.clientWidth ?? 800) - 280,
  );
  return (
    <div
      className={`${isFullscreen ? 'fixed inset-0 z-[60] h-[100dvh] w-screen' : 'relative h-full w-full'} overflow-hidden bg-slate-100`}
      data-map-focus-mode={isFullscreen ? 'true' : 'false'}
    >
      <div ref={containerRef} className="h-full w-full" />

      <UrbanMapControlsOverlay city={city} tracts={tracts} sensors={sensors} reports={reports} wildfires={wildfires} showInteractiveLegend={showInteractiveLegend} pickPinOnMapMode={pickPinOnMapMode} isFullscreen={isFullscreen} setIsFullscreen={setIsFullscreen} setPickPinOnMapMode={setPickPinOnMapMode} fitCityToBounds={fitCityToBounds} />

      <UrbanMapScenarioOverlays
        thermalWisps={thermalWisps}
        thermalPositions={thermalScreenPositions}
        wildfires={wildfires}
        wildfirePositions={wildfireScreenPositions}
        thermalVisible={effectiveVisibility['thermal-polygons'] !== false}
        pickPinOnMapMode={pickPinOnMapMode}
        wildfirePanelOpen={wildfirePanelOpen}
        setWildfirePanelOpen={setWildfirePanelOpen}
        focusWildfire={focusWildfire}
      />

      <UrbanMapHoverCards city={city} officialHover={officialHover} hoverPayload={hoverPayload} temperatureUnit={temperatureUnit} maxHoverLeft={maxHoverLeft} pickPinOnMapMode={pickPinOnMapMode} projectedTempByTractId={projectedTempByTractId} />

    </div>
  );
});
