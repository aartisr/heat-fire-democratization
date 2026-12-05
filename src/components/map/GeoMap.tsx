import type { FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import {
  AttributionControl,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
  type MapMouseEvent,
  type StyleSpecification,
} from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityId,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';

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
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  interactiveGeoJsonLayers?: boolean;
  className?: string;
  onMapReady?: (map: MapLibreMap) => void;
  onMapError?: (error: Error) => void;
  onMapClick?: (event: MapMouseEvent) => void;
  onSelectTract?: (tractId: string) => void;
  children?: ReactNode;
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
      'carto-positron': {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
          'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        ],
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap · CARTO',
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
        id: 'carto-positron-tiles',
        type: 'raster',
        source: 'carto-positron',
        paint: {
          'raster-opacity': 0.88,
          'raster-saturation': -0.2,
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
          'circle-stroke-color': '#FFFFFF',
          'circle-stroke-width': 1.5,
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

export function GeoMap({
  center = [-112.074, 33.448],
  zoom = 11.1,
  pitch = 38,
  bearing = -10,
  cityId,
  cartography,
  tractsGeoJson,
  sensorsGeoJson,
  reportsGeoJson,
  interactiveGeoJsonLayers = true,
  className = 'relative h-full w-full overflow-hidden bg-slate-100',
  onMapReady,
  onMapError,
  onMapClick,
  onSelectTract,
  children,
}: GeoMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const onMapReadyRef = useRef(onMapReady);
  onMapReadyRef.current = onMapReady;

  const onMapErrorRef = useRef(onMapError);
  onMapErrorRef.current = onMapError;

  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;

  const onSelectTractRef = useRef(onSelectTract);
  onSelectTractRef.current = onSelectTract;

  // Initialize MapLibre GL JS instance once with the light civic cartography style
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: createLightCivicCartographyStyle({
        center,
        cartography,
        tractsGeoJson,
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

    map.addControl(new NavigationControl({ showCompass: true }), 'top-right');
    map.addControl(
      new AttributionControl({
        compact: true,
        customAttribution: 'Civic GeoJSON · Landsat-9 · ACS',
      }),
      'bottom-right',
    );

    let readyNotified = false;
    const markReady = () => {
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
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  }, [mapReady, cityId, cartography, tractsGeoJson, sensorsGeoJson, reportsGeoJson]);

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
    sensorsGeoJson,
    reportsGeoJson,
  ]);

  // Synchronize GeoJSON layer visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const visibility = interactiveGeoJsonLayers ? 'visible' : 'none';
    for (const layerId of [
      'api-tracts-fill',
      'api-tracts-outline',
      'api-sensors-circle',
      'api-reports-circle',
    ]) {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, 'visibility', visibility);
      }
    }
  }, [mapReady, interactiveGeoJsonLayers]);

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

  return (
    <div className={className}>
      <div ref={containerRef} className="h-full w-full" />
      {children}
    </div>
  );
}
