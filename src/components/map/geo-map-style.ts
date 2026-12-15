import type { FeatureCollection, Geometry, GeoJsonProperties } from 'geojson';
import type { StyleSpecification } from 'maplibre-gl';
import type { CivicCartographyFeature } from '../../shared/schemas/heat.ts';
import { buildCartographyGeoJson, buildCivicGridGeoJson } from './geo-map-builders.ts';

export const LIGHT_CIVIC_STYLE_NAME = 'Light Civic Cartography';

export const EMPTY_FEATURE_COLLECTION: FeatureCollection = {
  type: 'FeatureCollection',
  features: [],
};

export interface LightCivicStyleOptions {
  center?: [number, number];
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  canopyGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  showGeoJsonLayers?: boolean;
}

/** Builds the reusable civic base style and its API-backed GeoJSON sources. */
export function createLightCivicCartographyStyle(options?: LightCivicStyleOptions): StyleSpecification {
  const center = options?.center ?? [-112.074, 33.448];
  const cartography = options?.cartography ?? [];
  const layerVisibility = options?.showGeoJsonLayers === false ? 'none' : 'visible';

  return {
    version: 8,
    name: LIGHT_CIVIC_STYLE_NAME,
    sources: {
      'esri-light-gray-base': {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 16,
        attribution: '© Esri, OpenStreetMap contributors',
      },
      'esri-light-gray-ref': {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        maxzoom: 16,
      },
      'civic-grid': { type: 'geojson', data: buildCivicGridGeoJson(center) },
      'civic-water': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'water') },
      'civic-parks': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'park') },
      'civic-corridors': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'corridor') },
      'api-tracts': { type: 'geojson', data: options?.tractsGeoJson ?? EMPTY_FEATURE_COLLECTION },
      'api-canopy': { type: 'geojson', data: options?.canopyGeoJson ?? EMPTY_FEATURE_COLLECTION },
      'api-sensors': { type: 'geojson', data: options?.sensorsGeoJson ?? EMPTY_FEATURE_COLLECTION },
      'api-reports': { type: 'geojson', data: options?.reportsGeoJson ?? EMPTY_FEATURE_COLLECTION },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#F1F5F9' } },
      { id: 'civic-grid-lines', type: 'line', source: 'civic-grid', paint: { 'line-color': '#E2E8F0', 'line-width': 1 } },
      { id: 'civic-water-fill', type: 'fill', source: 'civic-water', paint: { 'fill-color': '#DBEAFE', 'fill-outline-color': '#93C5FD' } },
      { id: 'civic-parks-fill', type: 'fill', source: 'civic-parks', paint: { 'fill-color': '#DCFCE7', 'fill-outline-color': '#86EFAC' } },
      { id: 'civic-corridors-fill', type: 'fill', source: 'civic-corridors', paint: { 'fill-color': '#CBD5E1' } },
      { id: 'esri-light-gray-base-tiles', type: 'raster', source: 'esri-light-gray-base', paint: { 'raster-opacity': 0.92 } },
      { id: 'esri-light-gray-ref-tiles', type: 'raster', source: 'esri-light-gray-ref', paint: { 'raster-opacity': 0.78 } },
      {
        id: 'api-tracts-fill', type: 'fill', source: 'api-tracts', layout: { visibility: layerVisibility },
        paint: { 'fill-color': ['coalesce', ['get', 'fillColor'], '#38BDF8'], 'fill-opacity': 0.72 },
      },
      {
        id: 'api-tracts-outline', type: 'line', source: 'api-tracts', layout: { visibility: layerVisibility },
        paint: { 'line-color': '#FFFFFF', 'line-width': 1.5, 'line-opacity': 0.85 },
      },
      {
        id: 'api-canopy-circle', type: 'circle', source: 'api-canopy', layout: { visibility: layerVisibility },
        paint: {
          'circle-radius': ['coalesce', ['get', 'radius'], 9],
          'circle-color': ['coalesce', ['get', 'color'], '#0D9488'],
          'circle-opacity': 0.8, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.85,
        },
      },
      {
        id: 'api-sensors-circle', type: 'circle', source: 'api-sensors', layout: { visibility: layerVisibility },
        paint: {
          'circle-radius': 5.5, 'circle-color': ['coalesce', ['get', 'color'], '#1D4ED8'],
          'circle-opacity': 0.92, 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5, 'circle-stroke-opacity': 0.92,
        },
      },
      {
        id: 'api-reports-circle', type: 'circle', source: 'api-reports', layout: { visibility: layerVisibility },
        paint: { 'circle-radius': 6.5, 'circle-color': ['coalesce', ['get', 'color'], '#B91C1C'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5 },
      },
    ],
  };
}
