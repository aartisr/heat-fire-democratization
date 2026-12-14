import { MapboxOverlay } from '@deck.gl/mapbox';
import {
  ChevronDown,
  ChevronUp,
  Expand,
  Flame,
  LocateFixed,
  Minimize,
} from 'lucide-react';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
  type MapMouseEvent,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAtlasStore } from '../../entities/city/model/use-atlas-store.ts';
import { useCityMapEvidence } from '../../entities/city/api/use-city-map-evidence.ts';
import { InteractiveMapLegend } from '../../features/layer-control/InteractiveMapLegend.tsx';
import { getWildfireEventsForCity } from '../../shared/data/wildfire-events.ts';
import { MapOrientationControl } from '../../components/map/MapControl.tsx';
import { geometryBounds } from '../../shared/lib/geo.ts';
import {
  defaultMapLayerRegistry,
  type MapHoverPayload,
} from '../../features/map-layers/plugin-registry.ts';
import {
  formatDeltaTemp,
  formatTemp,
  severityLabel,
  surfaceContextLabel,
  tierLabel,
} from '../../shared/lib/format.ts';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';
import {
  buildCartographyGeoJson,
  buildCityBoundaryGeoJson,
  buildFallbackReportsGeoJson,
  buildFallbackSensorsGeoJson,
  buildFallbackTractsGeoJson,
  buildGridGeoJson,
} from './map-geojson-builders.ts';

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
  const lastFitKeyRef = useRef<string | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [useNativeFallback, setUseNativeFallback] = useState(false);
  const [hoverPayload, setHoverPayload] = useState<MapHoverPayload | null>(
    null,
  );
  const [wildfirePanelOpen, setWildfirePanelOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wildfireScreenPositions, setWildfireScreenPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [thermalScreenPositions, setThermalScreenPositions] = useState<
    Record<string, { x: number; y: number }>
  >({});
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

  const selectedTractId = useAtlasStore((s) => s.selectedTractId);
  const hoveredTractId = useAtlasStore((s) => s.hoveredTractId);
  const visibleLayerIds = useAtlasStore((s) => s.visibleLayerIds);
  const layerOpacity = useAtlasStore((s) => s.layerOpacity);
  const minHviFilter = useAtlasStore((s) => s.minHviFilter);
  const sensorTypeFilter = useAtlasStore((s) => s.sensorTypeFilter);
  const mapExtrusion3D = useAtlasStore((s) => s.mapExtrusion3D);
  const temperatureUnit = useAtlasStore((s) => s.temperatureUnit);
  const pickPinOnMapMode = useAtlasStore((s) => s.pickPinOnMapMode);

  useEffect(() => {
    if (!isFullscreen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullscreen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isFullscreen]);

  const selectTract = useAtlasStore((s) => s.selectTract);
  const setHoveredTract = useAtlasStore((s) => s.setHoveredTract);
  const setDraftPinCoords = useAtlasStore((s) => s.setDraftPinCoords);
  const setPickPinOnMapMode = useAtlasStore((s) => s.setPickPinOnMapMode);

  const effectiveVisibility = visibleOverride ?? visibleLayerIds;

  const fitCityToBounds = useCallback((duration = 650) => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const boundary = buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary)
      .features[0]?.geometry;
    if (!boundary) return;

    const bounds = geometryBounds(boundary);
    if (!bounds) return;
    const mapWidth = containerRef.current?.clientWidth ?? 1024;
    const leftPadding = showInteractiveLegend
      ? Math.min(360, Math.max(24, mapWidth * 0.34))
      : 32;

    map.stop();
    map.fitBounds(bounds, {
      padding: { top: 52, right: 32, bottom: 48, left: leftPadding },
      maxZoom: 13,
      duration,
      essential: true,
    });
    map.once('moveend', () => {
      if (!mapRef.current) return;
      map.easeTo({
        pitch: mapExtrusion3D ? city.pitch : 0,
        bearing: mapExtrusion3D ? city.bearing : 0,
        duration: 220,
        essential: true,
      });
    });
  }, [authoritativeBoundary, city, mapExtrusion3D, mapReady, showInteractiveLegend, tracts]);

  useEffect(() => {
    if (!mapReady) return;
    const frame = requestAnimationFrame(() => {
      mapRef.current?.resize();
      fitCityToBounds(350);
    });
    return () => cancelAnimationFrame(frame);
    // The camera should refit only for an actual focus-mode transition, not
    // whenever a thermal dataset or hover state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFullscreen, mapReady]);
  const wildfires = useMemo(() => getWildfireEventsForCity(city.id), [city.id]);
  const thermalWisps = useMemo(
    () =>
      tracts
        .filter((tract) => tract.landSurfaceTempC - city.baselineMeanTempC >= 1.5)
        .sort((a, b) => b.landSurfaceTempC - a.landSurfaceTempC)
        .slice(0, 6),
    [city.baselineMeanTempC, tracts],
  );

  const focusWildfire = (event: (typeof wildfires)[number]) => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [event.lng, event.lat],
      zoom: Math.max(map.getZoom(), 12.2),
      duration: 650,
      essential: true,
    });
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    let frame = 0;
    const updatePositions = () => {
      frame = 0;
      const nextWildfirePositions: Record<string, { x: number; y: number }> = {};
      for (const event of wildfires) {
        const point = map.project([event.lng, event.lat]);
        nextWildfirePositions[event.id] = { x: point.x, y: point.y };
      }
      setWildfireScreenPositions(nextWildfirePositions);
      const nextThermalPositions: Record<string, { x: number; y: number }> = {};
      for (const tract of thermalWisps) {
        const point = map.project(tract.centroid);
        nextThermalPositions[tract.id] = { x: point.x, y: point.y };
      }
      setThermalScreenPositions(nextThermalPositions);
    };
    const scheduleUpdate = () => {
      if (frame) return;
      frame = requestAnimationFrame(updatePositions);
    };

    updatePositions();
    map.on('move', scheduleUpdate);
    map.on('resize', scheduleUpdate);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      map.off('move', scheduleUpdate);
      map.off('resize', scheduleUpdate);
    };
  }, [mapReady, thermalWisps, wildfires]);

  // Initialize MapLibre GL + deck.gl MapboxOverlay once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: {
        version: 8,
        name: 'Civic Light Cartography',
        sources: {
          'esri-light-gray-base': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 16,
            attribution: '© Esri, OpenStreetMap contributors',
          },
          'esri-light-gray-ref': {
            type: 'raster',
            tiles: [
              'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
            ],
            tileSize: 256,
            maxzoom: 16,
          },
          'civic-grid': {
            type: 'geojson',
            data: buildGridGeoJson(city.center),
          },
          'city-boundary': {
            type: 'geojson',
            data: buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary),
          },
          'census-tracts': {
            type: 'geojson',
            data: officialTracts,
          },
          'landsat-thermal': {
            type: 'geojson',
            data: landsatThermal,
          },
          'ecostress-thermal': {
            type: 'geojson',
            data: ecostressThermal,
          },
          'thermal-comparison': {
            type: 'geojson',
            data: thermalComparison,
          },
          'civic-water': {
            type: 'geojson',
            data: buildCartographyGeoJson(cartography, 'water'),
          },
          'civic-parks': {
            type: 'geojson',
            data: buildCartographyGeoJson(cartography, 'park'),
          },
          'civic-corridors': {
            type: 'geojson',
            data: buildCartographyGeoJson(cartography, 'corridor'),
          },
          'fallback-tracts': {
            type: 'geojson',
            data: buildFallbackTractsGeoJson(
              tracts,
              city.baselineMeanTempC,
              projectedTempByTractId,
            ),
          },
          'fallback-sensors': {
            type: 'geojson',
            data: buildFallbackSensorsGeoJson(sensors),
          },
          'fallback-reports': {
            type: 'geojson',
            data: buildFallbackReportsGeoJson(reports),
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#F1F5F9' },
          },
          {
            id: 'civic-grid-lines',
            type: 'line',
            source: 'civic-grid',
            paint: {
              'line-color': '#E2E8F0',
              'line-width': 1,
            },
          },
          {
            id: 'civic-water-fill',
            type: 'fill',
            source: 'civic-water',
            paint: {
              'fill-color': '#DBEAFE',
              'fill-outline-color': '#93C5FD',
            },
          },
          {
            id: 'civic-parks-fill',
            type: 'fill',
            source: 'civic-parks',
            paint: {
              'fill-color': '#DCFCE7',
              'fill-outline-color': '#86EFAC',
            },
          },
          {
            id: 'civic-corridors-fill',
            type: 'fill',
            source: 'civic-corridors',
            paint: {
              'fill-color': '#CBD5E1',
            },
          },
          {
            id: 'esri-light-gray-base-tiles',
            type: 'raster',
            source: 'esri-light-gray-base',
            paint: {
              'raster-opacity': 0.92,
            },
          },
          {
            id: 'esri-light-gray-ref-tiles',
            type: 'raster',
            source: 'esri-light-gray-ref',
            paint: {
              'raster-opacity': 0.78,
            },
          },
          {
            id: 'city-boundary-fill',
            type: 'fill',
            source: 'city-boundary',
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': '#2563EB',
              'fill-opacity': 0.035,
            },
          },
          {
            id: 'census-tracts-fill',
            type: 'fill',
            source: 'census-tracts',
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'equityIndex'], 0],
                0,
                '#E0F2FE',
                20,
                '#BAE6FD',
                40,
                '#C4B5FD',
                60,
                '#7C3AED',
              ],
              'fill-opacity': 0.34,
            },
          },
          {
            id: 'census-tracts-line',
            type: 'line',
            source: 'census-tracts',
            layout: { visibility: 'visible' },
            paint: {
              'line-color': '#94A3B8',
              'line-width': 0.8,
              'line-opacity': 0.55,
            },
          },
          {
            id: 'landsat-thermal-fill',
            type: 'fill',
            source: 'landsat-thermal',
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'landsatSurfaceTempC'], 25],
                20,
                '#38BDF8',
                30,
                '#FDE047',
                40,
                '#F97316',
                50,
                '#DC2626',
              ],
              'fill-opacity': [
                'case',
                ['has', 'landsatSurfaceTempC'],
                0.38,
                0,
              ],
              'fill-outline-color': '#FFFFFF',
            },
          },
          {
            id: 'ecostress-thermal-fill',
            type: 'fill',
            source: 'ecostress-thermal',
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': [
                'interpolate',
                ['linear'],
                ['coalesce', ['get', 'ecostressSurfaceTempC'], 25],
                20,
                '#67E8F9',
                30,
                '#FDE68A',
                40,
                '#FB923C',
                50,
                '#B91C1C',
              ],
              'fill-opacity': ['case', ['has', 'ecostressSurfaceTempC'], 0.3, 0],
              'fill-outline-color': '#FFFFFF',
            },
          },
          {
            id: 'thermal-comparison-fill',
            type: 'fill',
            source: 'thermal-comparison',
            layout: { visibility: 'visible' },
            paint: {
              'fill-color': [
                'match',
                ['get', 'thermalComparisonStatus'],
                'spatially-consistent',
                '#14B8A6',
                'seasonally-different',
                '#F59E0B',
                'strongly-different',
                '#EF4444',
                '#CBD5E1',
              ],
              'fill-opacity': [
                'case',
                ['!=', ['get', 'thermalComparisonStatus'], 'missing'],
                0.46,
                0,
              ],
              'fill-outline-color': '#FFFFFF',
            },
          },
          {
            id: 'city-boundary-line',
            type: 'line',
            source: 'city-boundary',
            layout: { visibility: 'visible' },
            paint: {
              'line-color': '#1D4ED8',
              'line-width': 2.5,
              'line-opacity': 0.9,
              'line-dasharray': [2.5, 1.5],
            },
          },
          {
            id: 'fallback-tracts-fill',
            type: 'fill',
            source: 'fallback-tracts',
            layout: { visibility: 'none' },
            paint: {
              'fill-color': ['get', 'fillColor'],
              'fill-opacity': 0.72,
              'fill-outline-color': '#FFFFFF',
            },
          },
          {
            id: 'fallback-sensors-circle',
            type: 'circle',
            source: 'fallback-sensors',
            layout: { visibility: 'none' },
            paint: {
              'circle-radius': 5.5,
              'circle-color': ['get', 'color'],
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 1.5,
            },
          },
          {
            id: 'fallback-reports-circle',
            type: 'circle',
            source: 'fallback-reports',
            layout: { visibility: 'none' },
            paint: {
              'circle-radius': 6.5,
              'circle-color': ['get', 'color'],
              'circle-stroke-color': '#FFFFFF',
              'circle-stroke-width': 1.5,
            },
          },
        ],
      },
      center: city.center,
      zoom: city.zoom,
      pitch: mapExtrusion3D ? city.pitch : 0,
      bearing: mapExtrusion3D ? city.bearing : 0,
      attributionControl: false,
    });

    map.addControl(
      new MapOrientationControl({ defaultPitch: city.pitch }) as unknown as IControl,
      'top-right',
    );
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution:
          'U.S. Census Bureau TIGERweb Incorporated Places (2026) · Landsat 8/9 Collection 2 · NASA ECOSTRESS · ACS',
      }),
      'bottom-right',
    );

    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
      onError: () => {
        setUseNativeFallback(true);
      },
    });

    let attached = false;
    const attachOverlay = () => {
      if (attached) return;
      attached = true;
      try {
        map.addControl(overlay as unknown as IControl);
        overlayRef.current = overlay;
      } catch {
        setUseNativeFallback(true);
      }
      setMapReady(true);
    };

    map.on('error', () => {
      // Suppress transient external tile network errors while still unlocking style controls
      if (map.isStyleLoaded() && !attached) {
        attachOverlay();
      }
    });

    map.once('style.load', attachOverlay);
    map.once('load', attachOverlay);
    if (map.isStyleLoaded()) {
      attachOverlay();
    }

    mapRef.current = map;

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' && containerRef.current
        ? new ResizeObserver(() => {
            map.resize();
          })
        : null;
    if (resizeObserver && containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver?.disconnect();
      setMapReady(false);
      overlayRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update civic basemap & fallback GeoJSON layers + fly camera when city changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const gridSrc = map.getSource('civic-grid') as GeoJSONSource | undefined;
    const boundarySrc = map.getSource('city-boundary') as GeoJSONSource | undefined;
    const censusTractsSrc = map.getSource('census-tracts') as GeoJSONSource | undefined;
    const landsatThermalSrc = map.getSource('landsat-thermal') as GeoJSONSource | undefined;
    const ecostressThermalSrc = map.getSource('ecostress-thermal') as GeoJSONSource | undefined;
    const thermalComparisonSrc = map.getSource('thermal-comparison') as GeoJSONSource | undefined;
    const waterSrc = map.getSource('civic-water') as GeoJSONSource | undefined;
    const parksSrc = map.getSource('civic-parks') as GeoJSONSource | undefined;
    const corridorSrc = map.getSource('civic-corridors') as
      | GeoJSONSource
      | undefined;

    gridSrc?.setData(buildGridGeoJson(city.center));
    boundarySrc?.setData(buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary));
    censusTractsSrc?.setData(officialTracts);
    landsatThermalSrc?.setData(landsatThermal);
    ecostressThermalSrc?.setData(ecostressThermal);
    thermalComparisonSrc?.setData(thermalComparison);
    waterSrc?.setData(buildCartographyGeoJson(cartography, 'water'));
    parksSrc?.setData(buildCartographyGeoJson(cartography, 'park'));
    corridorSrc?.setData(buildCartographyGeoJson(cartography, 'corridor'));

    const fallbackTractsSrc = map.getSource('fallback-tracts') as
      | GeoJSONSource
      | undefined;
    const fallbackSensorsSrc = map.getSource('fallback-sensors') as
      | GeoJSONSource
      | undefined;
    const fallbackReportsSrc = map.getSource('fallback-reports') as
      | GeoJSONSource
      | undefined;

    fallbackTractsSrc?.setData(
      buildFallbackTractsGeoJson(
        tracts,
        city.baselineMeanTempC,
        projectedTempByTractId,
      ),
    );
    fallbackSensorsSrc?.setData(buildFallbackSensorsGeoJson(sensors));
    fallbackReportsSrc?.setData(buildFallbackReportsGeoJson(reports));

  }, [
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
    mapExtrusion3D,
  ]);

  // Fit once to the fallback coverage and again when the authoritative city
  // boundary arrives. The second fit prevents a partial tract footprint from
  // becoming the user's remembered view.
  useEffect(() => {
    if (!mapReady) return;
    const fitKey = `${city.id}:${authoritativeBoundary ? 'official' : 'fallback'}`;
    if (lastFitKeyRef.current === fitKey) return;
    lastFitKeyRef.current = fitKey;
    fitCityToBounds();
  }, [authoritativeBoundary, city.id, fitCityToBounds, mapReady]);

  // Synchronize fallback MapLibre layers visibility if deck.gl fails
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const vis = (enabled: boolean) =>
      useNativeFallback && enabled ? 'visible' : 'none';
    const boundaryVis = (enabled: boolean) => (enabled ? 'visible' : 'none');

    if (map.getLayer('city-boundary-fill')) {
      map.setLayoutProperty(
        'city-boundary-fill',
        'visibility',
        boundaryVis(effectiveVisibility['city-boundary'] ?? true),
      );
    }
    if (map.getLayer('city-boundary-line')) {
      map.setLayoutProperty(
        'city-boundary-line',
        'visibility',
        boundaryVis(effectiveVisibility['city-boundary'] ?? true),
      );
    }
    if (map.getLayer('census-tracts-fill')) {
      map.setLayoutProperty(
        'census-tracts-fill',
        'visibility',
        boundaryVis(effectiveVisibility['census-tracts'] ?? true),
      );
    }
    if (map.getLayer('census-tracts-line')) {
      map.setLayoutProperty(
        'census-tracts-line',
        'visibility',
        boundaryVis(effectiveVisibility['census-tracts'] ?? true),
      );
    }
    if (map.getLayer('landsat-thermal-fill')) {
      map.setLayoutProperty(
        'landsat-thermal-fill',
        'visibility',
        boundaryVis(effectiveVisibility['landsat-thermal'] ?? true),
      );
    }
    if (map.getLayer('ecostress-thermal-fill')) {
      map.setLayoutProperty(
        'ecostress-thermal-fill',
        'visibility',
        boundaryVis(effectiveVisibility['ecostress-thermal'] ?? true),
      );
    }
    if (map.getLayer('thermal-comparison-fill')) {
      map.setLayoutProperty(
        'thermal-comparison-fill',
        'visibility',
        boundaryVis(effectiveVisibility['thermal-comparison'] ?? true),
      );
    }
    if (map.getLayer('census-tracts-line') && map.getLayer('landsat-thermal-fill')) {
      map.moveLayer('census-tracts-line');
    }

    if (map.getLayer('fallback-tracts-fill')) {
      map.setLayoutProperty(
        'fallback-tracts-fill',
        'visibility',
        vis(effectiveVisibility['thermal-polygons'] ?? true),
      );
      map.setPaintProperty(
        'fallback-tracts-fill',
        'fill-opacity',
        layerOpacity,
      );
    }
    if (map.getLayer('fallback-sensors-circle')) {
      map.setLayoutProperty(
        'fallback-sensors-circle',
        'visibility',
        vis(effectiveVisibility['sensor-grid'] ?? true),
      );
    }
    if (map.getLayer('fallback-reports-circle')) {
      map.setLayoutProperty(
        'fallback-reports-circle',
        'visibility',
        vis(effectiveVisibility['citizen-reports'] ?? true),
      );
    }
  }, [mapReady, useNativeFallback, effectiveVisibility, layerOpacity]);

  // Adjust pitch smoothly ONLY when toggling 3D/2D extrusion mode (do not interrupt city flyTo)
  const prevExtrusionRef = useRef(mapExtrusion3D);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (prevExtrusionRef.current !== mapExtrusion3D) {
      prevExtrusionRef.current = mapExtrusion3D;
      map.easeTo({
        pitch: mapExtrusion3D ? city.pitch : 0,
        bearing: mapExtrusion3D ? city.bearing : 0,
        duration: 300,
      });
    }
  }, [mapReady, mapExtrusion3D, city.pitch, city.bearing]);

  // Fly to selected tract if chosen from grid, sidebar list, or map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !selectedTractId) return;
    const tract = tracts.find((t) => t.id === selectedTractId);
    if (!tract) return;
    map.flyTo({
      center: tract.centroid,
      zoom: Math.max(map.getZoom(), 12.1),
      duration: 500,
    });
  }, [mapReady, selectedTractId, tracts]);

  // Handle pick-pin-on-map click or fallback tract click
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const handleClick = (e: MapMouseEvent) => {
      if (pickPinOnMapMode) {
        setDraftPinCoords([e.lngLat.lng, e.lngLat.lat]);
        setPickPinOnMapMode(false);
        return;
      }

      if (useNativeFallback && map.getLayer('fallback-tracts-fill')) {
        const hit = map.queryRenderedFeatures(e.point, {
          layers: ['fallback-tracts-fill'],
        });
        const id = hit[0]?.properties?.id;
        if (typeof id === 'string') {
          selectTract(id);
        }
      }
    };

    map.on('click', handleClick);
    map.getCanvas().style.cursor = pickPinOnMapMode ? 'crosshair' : '';

    return () => {
      map.off('click', handleClick);
      map.getCanvas().style.cursor = '';
    };
  }, [
    mapReady,
    pickPinOnMapMode,
    useNativeFallback,
    selectTract,
    setDraftPinCoords,
    setPickPinOnMapMode,
  ]);

  // Hovering official Census layers explains the evidence independently of
  // the synthetic planning polygons rendered by deck.gl.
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
      const features = map.queryRenderedFeatures(event.point, {
        layers,
      });
      const properties = features[0]?.properties as
        | Record<string, unknown>
        | undefined;
      setOfficialHover(
        properties
          ? { x: event.point.x, y: event.point.y, properties }
          : null,
      );
    };
    map.on('mousemove', handleMove);
    return () => {
      map.off('mousemove', handleMove);
    };
  }, [effectiveVisibility, mapReady]);

  // Build and push active deck.gl layers
  const deckLayers = useMemo(() => {
    return defaultMapLayerRegistry.buildActiveLayers(effectiveVisibility, {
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
        if (!pickPinOnMapMode) {
          selectTract(id);
        }
      },
      onHoverChange: (payload) => {
        setHoverPayload(payload);
        setHoveredTract(payload?.kind === 'tract' ? payload.data.id : null);
      },
    });
  }, [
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
    setHoveredTract,
  ]);

  useEffect(() => {
    if (!mapReady || !overlayRef.current || useNativeFallback) return;
    try {
      overlayRef.current.setProps({ layers: deckLayers });
    } catch {
      setUseNativeFallback(true);
    }
  }, [mapReady, deckLayers, useNativeFallback]);

  const maxHoverLeft = Math.max(
    16,
    (containerRef.current?.clientWidth ?? 800) - 280,
  );
  const officialHoverKind = officialHover
    ? officialHover.properties.thermalComparisonStatus != null
      ? 'comparison'
      : officialHover.properties.ecostressSurfaceTempC != null
        ? 'ecostress'
        : officialHover.properties.landsatSurfaceTempC != null
          ? 'landsat'
          : 'acs'
    : null;

  return (
    <div
      className={`${isFullscreen ? 'fixed inset-0 z-[60] h-[100dvh] w-screen' : 'relative h-full w-full'} overflow-hidden bg-slate-100`}
      data-map-focus-mode={isFullscreen ? 'true' : 'false'}
    >
      <div ref={containerRef} className="h-full w-full" />

      <button
        type="button"
        onClick={() => fitCityToBounds()}
        aria-label={`Fit ${city.name} boundary in map`}
        title={`Fit ${city.name} boundary`}
        className="absolute right-14 top-3 z-30 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-sm transition-colors hover:bg-white hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        <LocateFixed className="h-4 w-4" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={() => setIsFullscreen((value) => !value)}
        aria-pressed={isFullscreen}
        aria-label={isFullscreen ? 'Exit map focus mode' : 'Open map focus mode'}
        title={isFullscreen ? 'Exit map focus mode (Esc)' : 'Open map focus mode'}
        className="absolute right-3 top-3 z-30 inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200/90 bg-white/95 text-slate-700 shadow-md backdrop-blur-sm transition-colors hover:bg-white hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
      >
        {isFullscreen ? (
          <Minimize className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Expand className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {effectiveVisibility['thermal-polygons'] !== false &&
        thermalWisps.map((tract, index) => {
          const position = thermalScreenPositions[tract.id];
          if (!position) return null;
          return (
            <div
              key={`thermal-wisp-${tract.id}`}
              aria-hidden="true"
              className="pointer-events-none absolute z-20 h-20 w-16 -translate-x-1/2 -translate-y-full"
              style={{ left: position.x, top: position.y }}
            >
              <span className="thermal-source-glow" />
              <span
                className="thermal-vapor thermal-vapor-one"
                style={{ animationDelay: `${index * -0.32}s` }}
              />
              <span
                className="thermal-vapor thermal-vapor-two"
                style={{ animationDelay: `${index * -0.46 - 0.25}s` }}
              />
              <span
                className="thermal-vapor thermal-vapor-three"
                style={{ animationDelay: `${index * -0.58 - 0.48}s` }}
              />
            </div>
          );
        })}

      {wildfires.map((event) => {
        const position = wildfireScreenPositions[event.id];
        if (!position) return null;
        return (
          <button
            key={event.id}
            type="button"
            onClick={() => focusWildfire(event)}
            aria-label={`Focus ${event.name} wildfire scenario`}
            title={`Focus ${event.name}`}
            className="absolute z-10 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full p-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
            style={{ left: position.x, top: position.y }}
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-red-400/35" aria-hidden="true" />
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-red-700 text-white shadow-lg shadow-red-950/30">
              <Flame className="h-5 w-5 animate-[wildfire-flame_1.1s_ease-in-out_infinite]" aria-hidden="true" />
            </span>
          </button>
        );
      })}

      {wildfires.length > 0 && !pickPinOnMapMode && (
        <div className="absolute left-3 top-3 z-20 w-[min(320px,calc(100vw-1.5rem))] sm:left-4">
          <button
            type="button"
            onClick={() => setWildfirePanelOpen((value) => !value)}
            aria-expanded={wildfirePanelOpen}
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-red-200 bg-white/95 px-3 py-2.5 text-left shadow-md backdrop-blur-sm transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
          >
            <span className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
              <span className="absolute inset-0 animate-ping rounded-full bg-red-200/60" aria-hidden="true" />
              <Flame className="relative h-4 w-4" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[10px] font-bold uppercase tracking-[0.12em] text-red-700">
                Wildfire watch
              </span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-slate-900">
                {wildfires.length} planning {wildfires.length === 1 ? 'scenario' : 'scenarios'} on this atlas
              </span>
            </span>
            {wildfirePanelOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
            )}
          </button>

          {wildfirePanelOpen && (
            <div className="mt-2 max-h-[min(42dvh,360px)] overflow-y-auto rounded-xl border border-red-100 bg-white/95 p-3 shadow-lg backdrop-blur-sm">
              <div className="mb-2 text-[11px] leading-4 text-slate-600">
                Red rings and flame markers show demonstration planning scenarios—not live emergency dispatch.
              </div>
              <div className="space-y-2">
                {wildfires.map((event) => (
                  <div key={event.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">{event.name}</div>
                        <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-red-700">
                          {event.status} · {event.containmentPct}% contained
                        </div>
                      </div>
                      <Flame className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-red-100">
                      <div
                        className="h-full rounded-full bg-red-600"
                        style={{ width: `${event.containmentPct}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                      <span>{event.acres.toLocaleString()} estimated acres</span>
                      <button
                        type="button"
                        onClick={() => focusWildfire(event)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-1 font-semibold text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-red-700"
                      >
                        <LocateFixed className="h-3 w-3" aria-hidden="true" />
                        Focus
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showInteractiveLegend && !pickPinOnMapMode && (
        <div className="absolute bottom-[calc(8rem+env(safe-area-inset-bottom))] left-3 z-10 max-h-[calc(100%-10rem)] overflow-y-auto rounded-lg sm:bottom-4 sm:left-4 sm:max-h-[calc(100%-2rem)]">
          <InteractiveMapLegend
            city={city}
            tracts={tracts}
            sensors={sensors}
            reports={reports}
            wildfires={wildfires}
          />
        </div>
      )}

      {pickPinOnMapMode && (
        <div className="absolute left-1/2 top-4 z-20 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-blue-200 bg-white px-4 py-2.5 shadow-md">
          <span className="text-xs font-medium text-slate-800">
            Click anywhere on the map to set telemetry coordinates
          </span>
          <button
            type="button"
            onClick={() => setPickPinOnMapMode(false)}
            className="cursor-pointer whitespace-nowrap shrink-0 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        </div>
      )}

      {officialHover && !pickPinOnMapMode && (
        <div
          className="pointer-events-none absolute z-20 max-w-[290px] rounded-md border border-violet-200 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-xs"
          style={{
            left: Math.min(officialHover.x + 14, maxHoverLeft),
            top: Math.max(12, officialHover.y - 12),
          }}
        >
          <div className="text-xs font-semibold text-slate-900">
            {String(officialHover.properties.NAME ?? 'Census tract')}
          </div>
          <div className="mt-0.5 text-[10px] font-medium uppercase tracking-wide text-violet-700">
            {officialHoverKind === 'comparison'
              ? 'Cross-sensor comparison'
              : officialHoverKind === 'ecostress'
                ? 'ECOSTRESS thermal evidence'
                : officialHoverKind === 'landsat'
                  ? 'Landsat thermal evidence'
                  : 'ACS social vulnerability screen'}
          </div>
          <p className="mt-1 text-[11px] leading-4 text-slate-600">
            {officialHoverKind === 'comparison'
              ? 'ECOSTRESS minus Landsat. Dates differ, so this is seasonal comparison—not same-day validation.'
              : officialHoverKind === 'ecostress'
                ? 'NASA ECOSTRESS land-surface temperature after cloud, water, QC, and error filtering—not air temperature.'
                : officialHoverKind === 'landsat'
                  ? 'Landsat land-surface temperature after per-pixel QA filtering—not air temperature.'
                  : 'Relative socioeconomic screening—not measured temperature.'}
          </p>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2 text-[11px]">
            {officialHoverKind === 'acs' && (
              <>
                <span className="text-slate-500">Screen score</span>
                <span className="text-right font-mono font-semibold text-violet-800">
                  {Number.isFinite(Number(officialHover.properties.equityIndex))
                    ? `${officialHover.properties.equityIndex}/100`
                    : 'Unavailable'}
                </span>
                <span className="text-slate-500">Median income</span>
                <span className="text-right font-mono font-semibold text-slate-900">
                  {Number.isFinite(Number(officialHover.properties.medianIncomeUsd))
                    ? `$${Number(officialHover.properties.medianIncomeUsd).toLocaleString()}`
                    : 'Unavailable'}
                </span>
                <span className="text-slate-500">No internet</span>
                <span className="text-right font-mono font-semibold text-slate-900">
                  {Number.isFinite(Number(officialHover.properties.noInternetPct))
                    ? `${Number(officialHover.properties.noInternetPct).toFixed(1)}%`
                    : 'Unavailable'}
                </span>
              </>
            )}
            {officialHover.properties.landsatSurfaceTempC != null && (
              <>
                <span className="text-slate-500">Landsat surface</span>
                <span className="text-right font-mono font-semibold text-orange-700">
                  {formatTemp(Number(officialHover.properties.landsatSurfaceTempC), temperatureUnit)}
                </span>
              </>
            )}
            {officialHover.properties.ecostressSurfaceTempC != null && (
              <>
                <span className="text-slate-500">ECOSTRESS surface</span>
                <span className="text-right font-mono font-semibold text-red-700">
                  {formatTemp(Number(officialHover.properties.ecostressSurfaceTempC), temperatureUnit)}
                </span>
                <span className="text-slate-500">ECOSTRESS error</span>
                <span className="text-right font-mono font-semibold text-slate-900">
                  ±{Number(officialHover.properties.ecostressLSTErrorC).toFixed(1)}°
                </span>
              </>
            )}
            {officialHover.properties.thermalDifferenceC != null && (
              <>
                <span className="text-slate-500">ECOSTRESS − Landsat</span>
                <span className="text-right font-mono font-semibold text-teal-700">
                  {Number(officialHover.properties.thermalDifferenceC) > 0 ? '+' : ''}
                  {Number(officialHover.properties.thermalDifferenceC).toFixed(1)}°
                </span>
                <span className="text-slate-500">Comparison</span>
                <span className="text-right font-semibold text-slate-900">
                  {String(officialHover.properties.thermalComparisonStatus)
                    .replaceAll('-', ' ')}
                </span>
              </>
            )}
          </div>
          <div className="mt-2 border-t border-slate-100 pt-1.5 text-[10px] leading-3.5 text-slate-500">
            {officialHoverKind === 'acs'
              ? 'ACS 2018–22 · U.S. Census Bureau Planning Database. For prioritization, not individual prediction.'
              : 'Official tract geometry · quality-filtered land-surface evidence. Inspect source metadata for acquisition and coverage.'}
          </div>
        </div>
      )}

      {hoverPayload && !officialHover && !pickPinOnMapMode && (
        <div
          className="pointer-events-none absolute z-20 max-w-xs rounded-md border border-slate-200 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-xs"
          style={{
            left: Math.min(hoverPayload.x + 14, maxHoverLeft),
            top: Math.max(12, hoverPayload.y - 12),
          }}
        >
          {hoverPayload.kind === 'tract' && (
            <div>
              <div className="text-xs font-semibold text-slate-900">
                {hoverPayload.data.name}
              </div>
              <div className="text-[11px] text-slate-500">
                {hoverPayload.data.district} ·{' '}
                {tierLabel(hoverPayload.data.equityPriorityTier)}
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-3 border-t border-slate-100 pt-1.5 text-[11px]">
                <div>
                  <div className="text-slate-500">Surface</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatTemp(
                      projectedTempByTractId?.get(hoverPayload.data.id) ??
                        hoverPayload.data.landSurfaceTempC,
                      temperatureUnit,
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Canopy</div>
                  <div className="font-mono tabular-nums font-semibold text-teal-700">
                    {hoverPayload.data.treeCanopyPct.toFixed(1)}%
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">HVI</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {hoverPayload.data.heatVulnerabilityIndex.toFixed(1)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {hoverPayload.kind === 'sensor' && (
            <div>
              <div className="text-xs font-semibold text-slate-900">
                {hoverPayload.data.label}
              </div>
              <div className="text-[11px] text-slate-500">
                {hoverPayload.data.installedBy} ·{' '}
                {hoverPayload.data.status === 'active'
                  ? 'Active Node'
                  : 'Maintenance'}
              </div>
              <div className="mt-1 flex items-center gap-3 text-[11px] font-mono tabular-nums text-slate-800">
                <span>
                  {formatTemp(hoverPayload.data.currentTempC, temperatureUnit)}
                </span>
                <span>{hoverPayload.data.humidityPct}% RH</span>
              </div>
            </div>
          )}

          {hoverPayload.kind === 'report' && (
            <div>
              <div className="text-xs font-semibold text-slate-900">
                {hoverPayload.data.neighborhood}
              </div>
              <div className="text-[11px] text-slate-500">
                {severityLabel(hoverPayload.data.severity)} ·{' '}
                {surfaceContextLabel(hoverPayload.data.surfaceContext)}
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] text-slate-700">
                {hoverPayload.data.description}
              </p>
              <div className="mt-1 text-[11px] font-mono tabular-nums text-slate-600">
                Est.{' '}
                {formatTemp(
                  hoverPayload.data.ambientEstimateC,
                  temperatureUnit,
                )}{' '}
                (
                {formatDeltaTemp(
                  hoverPayload.data.ambientEstimateC - city.baselineMeanTempC,
                  temperatureUnit,
                )}
                )
              </div>
            </div>
          )}

          {hoverPayload.kind === 'wildfire' && (
            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                <span className="h-2 w-2 rounded-full bg-red-600" aria-hidden="true" />
                Wildfire scenario
              </div>
              <div className="mt-1 text-xs font-semibold text-slate-900">
                {hoverPayload.data.name}
              </div>
              <div className="mt-1.5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-1.5 text-[11px]">
                <div>
                  <div className="text-slate-500">Estimated footprint</div>
                  <div className="font-mono tabular-nums font-semibold text-slate-900">
                    {hoverPayload.data.acres.toLocaleString()} acres
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Contained</div>
                  <div className="font-mono tabular-nums font-semibold text-red-700">
                    {hoverPayload.data.containmentPct}%
                  </div>
                </div>
              </div>
              <div className="mt-1.5 text-[10px] text-slate-500">
                {hoverPayload.data.sourceLabel} · {hoverPayload.data.confidenceLabel}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
