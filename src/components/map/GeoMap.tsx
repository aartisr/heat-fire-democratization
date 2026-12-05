import { HeatmapLayer } from '@deck.gl/aggregation-layers';
import { MapboxOverlay } from '@deck.gl/mapbox';
import type { FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type IControl,
  type MapLayerMouseEvent,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CitizenReport,
  CityAnalyticsSummary,
  CivicCartographyFeature,
  CityId,
  NeighborhoodTract,
  SensorNode,
  ThermalHotspotPoint,
} from '../../shared/schemas/heat.ts';
import {
  DEFAULT_GEO_LAYER_CONTROLS,
  type GeoLayerControls,
  LayerLegend,
} from './LayerLegend.tsx';
import { MapOrientationControl } from './MapControl.tsx';

setWorkerUrl(maplibreWorkerUrl);

export const LIGHT_CIVIC_STYLE_NAME = 'Light Civic Cartography';

export const EMPTY_FEATURE_COLLECTION: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

export interface GeoMapProps {
  center?: [number, number];
  zoom?: number;
  pitch?: number;
  bearing?: number;
  cityId?: CityId;
  analytics?: CityAnalyticsSummary;
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  canopyGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  interactiveGeoJsonLayers?: boolean;
  enableDeckHeatmap?: boolean;
  showLayerLegend?: boolean;
  legendPosition?: 'bottom-left' | 'top-left' | 'bottom-right' | 'top-right';
  layerControls?: GeoLayerControls;
  onLayerControlsChange?: (controls: GeoLayerControls) => void;
  className?: string;
  onMapReady?: (map: MapLibreMap) => void;
  onMapError?: (error: Error) => void;
  onMapClick?: (event: MapMouseEvent) => void;
  onSelectTract?: (tractId: string) => void;
  children?: ReactNode;
}

export function extractHotspotsFromTractsGeoJson(
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>,
): ThermalHotspotPoint[] {
  if (!tractsGeoJson?.features?.length) return [];

  const points: Array<
    Omit<ThermalHotspotPoint, 'intensityWeight'>
  > = [];

  for (const feature of tractsGeoJson.features) {
    const props = feature.properties ?? {};
    let lng = 0;
    let lat = 0;
    let hasCoord = false;

    if (feature.geometry.type === 'Point') {
      [lng, lat] = feature.geometry.coordinates;
      hasCoord = true;
    } else if (
      feature.geometry.type === 'Polygon' &&
      feature.geometry.coordinates[0]?.length
    ) {
      const ring = feature.geometry.coordinates[0];
      const count = ring.length > 1 ? ring.length - 1 : ring.length;
      let sumLng = 0;
      let sumLat = 0;
      for (let i = 0; i < count; i++) {
        sumLng += ring[i][0];
        sumLat += ring[i][1];
      }
      lng = sumLng / count;
      lat = sumLat / count;
      hasCoord = true;
    }

    if (!hasCoord) continue;

    const surfaceTempC = Number(props.landSurfaceTempC ?? 38);
    const heatVulnerabilityIndex = Number(props.heatVulnerabilityIndex ?? 50);

    points.push({
      tractId: String(props.id ?? `tract-${points.length}`),
      name: String(props.name ?? 'Census Tract'),
      lng,
      lat,
      surfaceTempC,
      heatVulnerabilityIndex,
    });
  }

  if (points.length === 0) return [];

  const minTemp = Math.min(...points.map((p) => p.surfaceTempC));
  const maxTemp = Math.max(...points.map((p) => p.surfaceTempC));
  const tempSpan = Math.max(0.5, maxTemp - minTemp);

  return points.map((p) => {
    const normalizedTemp = (p.surfaceTempC - minTemp) / tempSpan;
    const hviFactor = 0.65 + (p.heatVulnerabilityIndex / 100) * 0.35;
    return {
      ...p,
      intensityWeight: Number(
        Math.max(0.15, Math.min(1, (0.2 + normalizedTemp * 0.8) * hviFactor)).toFixed(3),
      ),
    };
  });
}

export function buildCivicGridGeoJson(
  center: [number, number],
): FeatureCollection {
  const [cLng, cLat] = center;
  const features: FeatureCollection['features'] = [];
  const step = 0.03;
  const span = 0.36;

  for (let d = -span; d <= span; d += step) {
    const lng = Number((cLng + d).toFixed(4));
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, cLat - span],
          [lng, cLat + span],
        ],
      },
    });

    const lat = Number((cLat + d).toFixed(4));
    features.push({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [cLng - span, lat],
          [cLng + span, lat],
        ],
      },
    });
  }

  return { type: 'FeatureCollection', features };
}

export function buildCartographyGeoJson(
  features: CivicCartographyFeature[],
  kind: CivicCartographyFeature['kind'],
): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: features
      .filter((feature) => feature.kind === kind)
      .map((feature) => ({
        type: 'Feature',
        properties: { name: feature.name, kind: feature.kind },
        geometry: {
          type: 'Polygon',
          coordinates: feature.coordinates,
        },
      })),
  };
}

export function tractsToGeoJson(
  tracts: NeighborhoodTract[],
  baselineMeanTempC: number,
): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: tracts.map((tract) => {
      const delta = tract.landSurfaceTempC - baselineMeanTempC;
      const fillColor =
        delta <= -2.0
          ? '#0D9488'
          : delta <= 0.5
            ? '#38BDF8'
            : delta <= 2.5
              ? '#F59E0B'
              : delta <= 4.3
                ? '#EA580C'
                : '#DC2626';

      return {
        type: 'Feature',
        properties: {
          id: tract.id,
          name: tract.name,
          district: tract.district,
          landSurfaceTempC: tract.landSurfaceTempC,
          treeCanopyPct: tract.treeCanopyPct,
          heatVulnerabilityIndex: tract.heatVulnerabilityIndex,
          equityPriorityTier: tract.equityPriorityTier,
          fillColor,
        },
        geometry: {
          type: 'Polygon',
          coordinates: tract.polygon,
        },
      };
    }),
  };
}

export function tractsToCanopyGeoJson(
  tracts: NeighborhoodTract[],
): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: tracts.map((tract) => {
      const color =
        tract.treeCanopyPct >= 22
          ? '#0D9488'
          : tract.treeCanopyPct >= 13
            ? '#14B8A6'
            : '#94A3B8';
      const radius = Math.max(6, Math.min(18, Math.round(tract.treeCanopyPct * 0.55)));

      return {
        type: 'Feature',
        properties: {
          id: tract.id,
          name: tract.name,
          treeCanopyPct: tract.treeCanopyPct,
          color,
          radius,
        },
        geometry: {
          type: 'Point',
          coordinates: tract.centroid,
        },
      };
    }),
  };
}

export function sensorsToGeoJson(sensors: SensorNode[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: sensors.map((sensor) => ({
      type: 'Feature',
      properties: {
        id: sensor.id,
        tractId: sensor.tractId,
        label: sensor.label,
        sensorType: sensor.sensorType,
        currentTempC: sensor.currentTempC,
        status: sensor.status,
        color:
          sensor.status === 'maintenance'
            ? '#D97706'
            : sensor.sensorType === 'community_iot'
              ? '#1D4ED8'
              : '#0F172A',
      },
      geometry: {
        type: 'Point',
        coordinates: [sensor.lng, sensor.lat],
      },
    })),
  };
}

export function reportsToGeoJson(reports: CitizenReport[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: reports.map((report) => ({
      type: 'Feature',
      properties: {
        id: report.id,
        tractId: report.tractId,
        neighborhood: report.neighborhood,
        severity: report.severity,
        surfaceContext: report.surfaceContext,
        ambientEstimateC: report.ambientEstimateC,
        color:
          report.severity === 'extreme'
            ? '#B91C1C'
            : report.severity === 'high'
              ? '#D97706'
              : '#0284C7',
      },
      geometry: {
        type: 'Point',
        coordinates: [report.lng, report.lat],
      },
    })),
  };
}

export function createLightCivicCartographyStyle(options?: {
  center?: [number, number];
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection;
  canopyGeoJson?: FeatureCollection;
  sensorsGeoJson?: FeatureCollection;
  reportsGeoJson?: FeatureCollection;
  showGeoJsonLayers?: boolean;
}): StyleSpecification {
  const center = options?.center ?? [-112.074, 33.448];
  const cartography = options?.cartography ?? [];
  const layerVisibility =
    options?.showGeoJsonLayers === false ? 'none' : 'visible';

  return {
    version: 8,
    name: LIGHT_CIVIC_STYLE_NAME,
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
        data: buildCivicGridGeoJson(center),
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
      'api-tracts': {
        type: 'geojson',
        data: options?.tractsGeoJson ?? EMPTY_FEATURE_COLLECTION,
      },
      'api-canopy': {
        type: 'geojson',
        data: options?.canopyGeoJson ?? EMPTY_FEATURE_COLLECTION,
      },
      'api-sensors': {
        type: 'geojson',
        data: options?.sensorsGeoJson ?? EMPTY_FEATURE_COLLECTION,
      },
      'api-reports': {
        type: 'geojson',
        data: options?.reportsGeoJson ?? EMPTY_FEATURE_COLLECTION,
      },
    },
    layers: [
      {
        id: 'background',
        type: 'background',
        paint: {
          'background-color': '#F1F5F9',
        },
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
        id: 'api-tracts-fill',
        type: 'fill',
        source: 'api-tracts',
        layout: {
          visibility: layerVisibility,
        },
        paint: {
          'fill-color': ['coalesce', ['get', 'fillColor'], '#38BDF8'],
          'fill-opacity': 0.72,
        },
      },
      {
        id: 'api-tracts-outline',
        type: 'line',
        source: 'api-tracts',
        layout: {
          visibility: layerVisibility,
        },
        paint: {
          'line-color': '#FFFFFF',
          'line-width': 1.5,
          'line-opacity': 0.85,
        },
      },
      {
        id: 'api-canopy-circle',
        type: 'circle',
        source: 'api-canopy',
        layout: {
          visibility: layerVisibility,
        },
        paint: {
          'circle-radius': ['coalesce', ['get', 'radius'], 9],
          'circle-color': ['coalesce', ['get', 'color'], '#0D9488'],
          'circle-opacity': 0.8,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 0.85,
        },
      },
      {
        id: 'api-sensors-circle',
        type: 'circle',
        source: 'api-sensors',
        layout: {
          visibility: layerVisibility,
        },
        paint: {
          'circle-radius': 5.5,
          'circle-color': ['coalesce', ['get', 'color'], '#1D4ED8'],
          'circle-opacity': 0.92,
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1.5,
          'circle-stroke-opacity': 0.92,
        },
      },
      {
        id: 'api-reports-circle',
        type: 'circle',
        source: 'api-reports',
        layout: {
          visibility: layerVisibility,
        },
        paint: {
          'circle-radius': 6.5,
          'circle-color': ['coalesce', ['get', 'color'], '#B91C1C'],
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1.5,
        },
      },
    ],
  };
}

const LEGEND_POSITION_CLASS: Record<
  NonNullable<GeoMapProps['legendPosition']>,
  string
> = {
  'bottom-left': 'bottom-4 left-4',
  'top-left': 'top-4 left-4',
  'bottom-right': 'bottom-10 right-4',
  'top-right': 'top-4 right-14',
};

export function GeoMap({
  center = [-112.074, 33.448],
  zoom = 11.1,
  pitch = 38,
  bearing = -10,
  cityId,
  analytics,
  cartography,
  tractsGeoJson,
  canopyGeoJson,
  sensorsGeoJson,
  reportsGeoJson,
  interactiveGeoJsonLayers = true,
  enableDeckHeatmap = true,
  showLayerLegend = true,
  legendPosition = 'bottom-left',
  layerControls: controlledLayerControls,
  onLayerControlsChange,
  className = 'relative h-full w-full overflow-hidden bg-slate-100',
  onMapReady,
  onMapError,
  onMapClick,
  onSelectTract,
  children,
}: GeoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [heatmapError, setHeatmapError] = useState(false);
  const [fetchedAnalytics, setFetchedAnalytics] =
    useState<CityAnalyticsSummary | null>(null);
  const [internalLayerControls, setInternalLayerControls] =
    useState<GeoLayerControls>(DEFAULT_GEO_LAYER_CONTROLS);

  const activeLayerControls = controlledLayerControls ?? internalLayerControls;
  const effectiveAnalytics = analytics ?? fetchedAnalytics;

  const handleLayerControlsChange = (nextControls: GeoLayerControls) => {
    if (!controlledLayerControls) {
      setInternalLayerControls(nextControls);
    }
    onLayerControlsChange?.(nextControls);
  };

  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const onMapErrorRef = useRef(onMapError);
  onMapErrorRef.current = onMapError;

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const onSelectTractRef = useRef(onSelectTract);
  onSelectTractRef.current = onSelectTract;

  // URL state persistence initialization from search params
  useEffect(() => {
    if (typeof window === 'undefined' || controlledLayerControls) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const urlLayers = params.get('layers');
      if (urlLayers) {
        const parsed = JSON.parse(urlLayers) as Partial<GeoLayerControls>;
        if (parsed && typeof parsed === 'object') {
          setInternalLayerControls((prev) => ({
            heatIsland: parsed.heatIsland ?? prev.heatIsland,
            treeCanopy: parsed.treeCanopy ?? prev.treeCanopy,
            sensors: parsed.sensors ?? prev.sensors,
          }));
        }
      }
    } catch {
      // Ignore parse errors
    }
  }, [controlledLayerControls]);

  // Synchronize map zoom, city, and enabled layers to URL search params in real time
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || typeof window === 'undefined') return;

    const updateUrlParams = () => {
      const params = new URLSearchParams(window.location.search);
      if (cityId) params.set('city', cityId);
      params.set('zoom', map.getZoom().toFixed(1));
      params.set(
        'layers',
        JSON.stringify({
          heatIsland: activeLayerControls.heatIsland,
          treeCanopy: activeLayerControls.treeCanopy,
          sensors: activeLayerControls.sensors,
        }),
      );
      const query = params.toString();
      const newUrl = `${window.location.pathname}${query ? `?${query}` : ''}`;
      window.history.replaceState({}, '', newUrl);
    };

    map.on('zoomend', updateUrlParams);
    map.on('moveend', updateUrlParams);
    updateUrlParams();

    return () => {
      map.off('zoomend', updateUrlParams);
      map.off('moveend', updateUrlParams);
    };
  }, [mapReady, cityId, activeLayerControls]);

  // Initialize MapLibre GL JS instance and deck.gl MapboxOverlay once with the light civic cartography style
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: createLightCivicCartographyStyle({
        center,
        cartography,
        tractsGeoJson,
        canopyGeoJson,
        sensorsGeoJson,
        reportsGeoJson,
        showGeoJsonLayers: interactiveGeoJsonLayers,
      }),
      center,
      zoom,
      pitch,
      bearing,
      attributionControl: false,
    });

    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
      onError: (err) => {
        if (!err.message.includes('maxTextureDimension2D')) {
          setHeatmapError(true);
        }
      },
    });
    overlayRef.current = overlay;

    map.addControl(
      new MapOrientationControl({ defaultPitch: pitch }) as unknown as IControl,
      'top-right',
    );
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: 'Civic GeoJSON · Landsat-9 · ACS',
      }),
      'bottom-right',
    );

    let readyNotified = false;
    let overlayAttached = false;
    const markReady = () => {
      if (!overlayAttached) {
        map.addControl(overlay as unknown as IControl);
        overlayAttached = true;
      }
      if (readyNotified) return;
      readyNotified = true;
      setMapReady(true);
      onMapReadyRef.current?.(map);
    };

    map.once('style.load', markReady);
    map.once('load', markReady);
    if (map.isStyleLoaded()) {
      markReady();
    }

    map.on('error', (event) => {
      if (map.isStyleLoaded() && !readyNotified) {
        markReady();
      }
      if (event.error instanceof Error) {
        onMapErrorRef.current?.(event.error);
      }
    });

    mapRef.current = map;

    return () => {
      setMapReady(false);
      overlayRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hydrate city analytics from /api/cities/:cityId/analytics for the dynamic deck.gl HeatmapLayer
  useEffect(() => {
    if (!cityId || analytics) {
      if (!cityId) {
        setFetchedAnalytics(null);
      }
      return;
    }

    let cancelled = false;
    const loadAnalytics = async () => {
      try {
        const res = await fetch(`/api/cities/${cityId}/analytics`);
        if (!res.ok || cancelled) return;
        const json = (await res.json()) as {
          summary: CityAnalyticsSummary;
        };
        if (!cancelled && json.summary) {
          setFetchedAnalytics(json.summary);
        }
      } catch (err) {
        if (!cancelled && err instanceof Error) {
          onMapErrorRef.current?.(err);
        }
      }
    };

    void loadAnalytics();

    return () => {
      cancelled = true;
    };
  }, [cityId, analytics]);

  // Optional built-in API endpoint hydration when cityId is provided without explicit GeoJSON props
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !cityId) return;

    let cancelled = false;
    const loadCityDatasets = async () => {
      try {
        const [cartoRes, citiesRes, tractsRes, sensorsRes, reportsRes] =
          await Promise.all([
            fetch(`/api/cities/${cityId}/cartography`),
            fetch('/api/cities'),
            fetch(`/api/cities/${cityId}/tracts`),
            fetch(`/api/cities/${cityId}/sensors`),
            fetch(`/api/cities/${cityId}/reports`),
          ]);

        if (cancelled) return;

        if (cartoRes.ok && !cartography) {
          const cartoJson = (await cartoRes.json()) as {
            features: CivicCartographyFeature[];
          };
          (map.getSource('civic-water') as GeoJSONSource | undefined)?.setData(
            buildCartographyGeoJson(cartoJson.features, 'water'),
          );
          (map.getSource('civic-parks') as GeoJSONSource | undefined)?.setData(
            buildCartographyGeoJson(cartoJson.features, 'park'),
          );
          (
            map.getSource('civic-corridors') as GeoJSONSource | undefined
          )?.setData(buildCartographyGeoJson(cartoJson.features, 'corridor'));
        }

        if (tractsRes.ok && citiesRes.ok && !tractsGeoJson) {
          const citiesJson = (await citiesRes.json()) as {
            cities: Array<{ id: CityId; baselineMeanTempC: number }>;
          };
          const tractsJson = (await tractsRes.json()) as {
            tracts: NeighborhoodTract[];
          };
          const baseline =
            citiesJson.cities.find((c) => c.id === cityId)?.baselineMeanTempC ??
            38;
          (map.getSource('api-tracts') as GeoJSONSource | undefined)?.setData(
            tractsToGeoJson(tractsJson.tracts, baseline),
          );
          if (!canopyGeoJson) {
            (map.getSource('api-canopy') as GeoJSONSource | undefined)?.setData(
              tractsToCanopyGeoJson(tractsJson.tracts),
            );
          }
        }

        if (sensorsRes.ok && !sensorsGeoJson) {
          const sensorsJson = (await sensorsRes.json()) as {
            sensors: SensorNode[];
          };
          (map.getSource('api-sensors') as GeoJSONSource | undefined)?.setData(
            sensorsToGeoJson(sensorsJson.sensors),
          );
        }

        if (reportsRes.ok && !reportsGeoJson) {
          const reportsJson = (await reportsRes.json()) as {
            reports: CitizenReport[];
          };
          (map.getSource('api-reports') as GeoJSONSource | undefined)?.setData(
            reportsToGeoJson(reportsJson.reports),
          );
        }
      } catch (err) {
        if (!cancelled && err instanceof Error) {
          onMapErrorRef.current?.(err);
        }
      }
    };

    void loadCityDatasets();

    return () => {
      cancelled = true;
    };
  }, [
    mapReady,
    cityId,
    cartography,
    tractsGeoJson,
    canopyGeoJson,
    sensorsGeoJson,
    reportsGeoJson,
  ]);

  // Push caller-provided GeoJSON sources into MapLibre whenever props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    (map.getSource('civic-grid') as GeoJSONSource | undefined)?.setData(
      buildCivicGridGeoJson(center),
    );

    if (cartography) {
      (map.getSource('civic-water') as GeoJSONSource | undefined)?.setData(
        buildCartographyGeoJson(cartography, 'water'),
      );
      (map.getSource('civic-parks') as GeoJSONSource | undefined)?.setData(
        buildCartographyGeoJson(cartography, 'park'),
      );
      (map.getSource('civic-corridors') as GeoJSONSource | undefined)?.setData(
        buildCartographyGeoJson(cartography, 'corridor'),
      );
    }

    if (tractsGeoJson) {
      (map.getSource('api-tracts') as GeoJSONSource | undefined)?.setData(
        tractsGeoJson,
      );
    }
    if (canopyGeoJson) {
      (map.getSource('api-canopy') as GeoJSONSource | undefined)?.setData(
        canopyGeoJson,
      );
    }
    if (sensorsGeoJson) {
      (map.getSource('api-sensors') as GeoJSONSource | undefined)?.setData(
        sensorsGeoJson,
      );
    }
    if (reportsGeoJson) {
      (map.getSource('api-reports') as GeoJSONSource | undefined)?.setData(
        reportsGeoJson,
      );
    }
  }, [
    mapReady,
    center,
    cartography,
    tractsGeoJson,
    canopyGeoJson,
    sensorsGeoJson,
    reportsGeoJson,
  ]);

  // Synchronize GeoJSON layer visibility and opacity from LayerLegend controls
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const heatVisible =
      interactiveGeoJsonLayers && activeLayerControls.heatIsland.visible;
    const canopyVisible =
      interactiveGeoJsonLayers && activeLayerControls.treeCanopy.visible;
    const sensorsVisible =
      interactiveGeoJsonLayers && activeLayerControls.sensors.visible;

    if (map.getLayer('api-tracts-fill')) {
      map.setLayoutProperty(
        'api-tracts-fill',
        'visibility',
        heatVisible ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'api-tracts-fill',
        'fill-opacity',
        activeLayerControls.heatIsland.opacity,
      );
    }

    if (map.getLayer('api-tracts-outline')) {
      map.setLayoutProperty(
        'api-tracts-outline',
        'visibility',
        heatVisible ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'api-tracts-outline',
        'line-opacity',
        Math.min(1, activeLayerControls.heatIsland.opacity + 0.15),
      );
    }

    if (map.getLayer('api-canopy-circle')) {
      map.setLayoutProperty(
        'api-canopy-circle',
        'visibility',
        canopyVisible ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'api-canopy-circle',
        'circle-opacity',
        activeLayerControls.treeCanopy.opacity,
      );
      map.setPaintProperty(
        'api-canopy-circle',
        'circle-stroke-opacity',
        activeLayerControls.treeCanopy.opacity,
      );
    }

    if (map.getLayer('civic-parks-fill')) {
      map.setLayoutProperty(
        'civic-parks-fill',
        'visibility',
        activeLayerControls.treeCanopy.visible ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'civic-parks-fill',
        'fill-opacity',
        activeLayerControls.treeCanopy.opacity,
      );
    }

    if (map.getLayer('api-sensors-circle')) {
      map.setLayoutProperty(
        'api-sensors-circle',
        'visibility',
        sensorsVisible ? 'visible' : 'none',
      );
      map.setPaintProperty(
        'api-sensors-circle',
        'circle-opacity',
        activeLayerControls.sensors.opacity,
      );
      map.setPaintProperty(
        'api-sensors-circle',
        'circle-stroke-opacity',
        activeLayerControls.sensors.opacity,
      );
    }

    if (map.getLayer('api-reports-circle')) {
      map.setLayoutProperty(
        'api-reports-circle',
        'visibility',
        interactiveGeoJsonLayers ? 'visible' : 'none',
      );
    }
  }, [mapReady, interactiveGeoJsonLayers, activeLayerControls]);

  // Smooth camera updates when viewport props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    map.easeTo({
      center,
      zoom,
      pitch,
      bearing,
      duration: 500,
    });
  }, [mapReady, center, zoom, pitch, bearing]);

  // Wire tract selection and map click handlers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const handleTractClick = (e: MapLayerMouseEvent) => {
      const featureId = e.features?.[0]?.properties?.id;
      if (typeof featureId === 'string') {
        onSelectTractRef.current?.(featureId);
      }
    };

    const handleTractEnter = () => {
      map.getCanvas().style.cursor = 'pointer';
    };

    const handleTractLeave = () => {
      map.getCanvas().style.cursor = '';
    };

    const handleGenericClick = (e: MapMouseEvent) => {
      onMapClickRef.current?.(e);
    };

    map.on('click', 'api-tracts-fill', handleTractClick);
    map.on('mouseenter', 'api-tracts-fill', handleTractEnter);
    map.on('mouseleave', 'api-tracts-fill', handleTractLeave);
    map.on('click', handleGenericClick);

    return () => {
      map.off('click', 'api-tracts-fill', handleTractClick);
      map.off('mouseenter', 'api-tracts-fill', handleTractEnter);
      map.off('mouseleave', 'api-tracts-fill', handleTractLeave);
      map.off('click', handleGenericClick);
      map.getCanvas().style.cursor = '';
    };
  }, [mapReady]);

  const heatmapPoints = useMemo<ThermalHotspotPoint[]>(() => {
    if (effectiveAnalytics?.thermalHotspots?.length) {
      return effectiveAnalytics.thermalHotspots;
    }
    return extractHotspotsFromTractsGeoJson(tractsGeoJson);
  }, [effectiveAnalytics?.thermalHotspots, tractsGeoJson]);

  const heatmapVisible =
    interactiveGeoJsonLayers &&
    activeLayerControls.heatIsland.visible &&
    enableDeckHeatmap &&
    !heatmapError &&
    heatmapPoints.length > 0;

  const heatmapLayer = useMemo(() => {
    if (!heatmapVisible) return null;

    return new HeatmapLayer<ThermalHotspotPoint>({
      id: 'heat-island-heatmap-layer',
      data: heatmapPoints,
      visible: true,
      opacity: activeLayerControls.heatIsland.opacity,
      getPosition: (d) => [d.lng, d.lat],
      getWeight: (d) => d.intensityWeight,
      radiusPixels: 78,
      intensity: 1.35,
      threshold: 0.05,
      colorRange: [
        [13, 148, 136, 90],
        [56, 189, 248, 135],
        [245, 158, 11, 175],
        [234, 88, 12, 205],
        [220, 38, 38, 225],
        [153, 27, 27, 245],
      ],
      updateTriggers: {
        getPosition: [effectiveAnalytics?.cityId, heatmapPoints.length],
        getWeight: [
          effectiveAnalytics?.cityId,
          effectiveAnalytics?.minSurfaceTempC,
          effectiveAnalytics?.maxSurfaceTempC,
        ],
      },
    });
  }, [
    heatmapVisible,
    heatmapPoints,
    activeLayerControls.heatIsland.opacity,
    effectiveAnalytics?.cityId,
    effectiveAnalytics?.minSurfaceTempC,
    effectiveAnalytics?.maxSurfaceTempC,
  ]);

  // Synchronize deck.gl HeatmapLayer props onto MapboxOverlay
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay || !mapReady) return;
    overlay.setProps({
      layers: heatmapLayer ? [heatmapLayer] : [],
    });
  }, [mapReady, heatmapLayer]);

  const heatRangeLabels = effectiveAnalytics
    ? {
        cool: `${effectiveAnalytics.minSurfaceTempC.toFixed(1)}°C`,
        base: `Mean ${effectiveAnalytics.meanSurfaceTempC.toFixed(1)}°C`,
        severe: `${effectiveAnalytics.maxSurfaceTempC.toFixed(1)}°C`,
      }
    : undefined;

  const legendSubtitle = effectiveAnalytics
    ? `${effectiveAnalytics.tractCount} tracts · ${effectiveAnalytics.activeSensorCount} sensors`
    : undefined;

  return (
    <div className={className}>
      <div ref={containerRef} className="h-full w-full" />
      {showLayerLegend && (
        <div className={`absolute z-10 ${LEGEND_POSITION_CLASS[legendPosition]}`}>
          <LayerLegend
            controls={activeLayerControls}
            onChange={handleLayerControlsChange}
            subtitle={legendSubtitle}
            heatRangeLabels={heatRangeLabels}
          />
        </div>
      )}
      {children}
    </div>
  );
}
