import type { FeatureCollection, Geometry } from 'geojson';
import type { StyleSpecification } from 'maplibre-gl';
import type { CityProfile, CivicCartographyFeature, CitizenReport, NeighborhoodTract, SensorNode } from '../../shared/schemas/heat.ts';
import { buildCartographyGeoJson, buildCityBoundaryGeoJson, buildFallbackReportsGeoJson, buildFallbackSensorsGeoJson, buildFallbackTractsGeoJson, buildGridGeoJson } from './map-geojson-builders.ts';

interface UrbanMapStyleOptions {
  city: CityProfile;
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  cartography: CivicCartographyFeature[];
  projectedTempByTractId?: Map<string, number>;
  authoritativeBoundary?: Geometry;
  officialTracts: FeatureCollection;
  landsatThermal: FeatureCollection;
  ecostressThermal: FeatureCollection;
  thermalComparison: FeatureCollection;
  mapExtrusion3D: boolean;
}

/** Builds the complete MapLibre style used by the authoritative/fallback atlas. */
export function createUrbanMapStyle({ city, tracts, sensors, reports, cartography, projectedTempByTractId, authoritativeBoundary, officialTracts, landsatThermal, ecostressThermal, thermalComparison, mapExtrusion3D }: UrbanMapStyleOptions): StyleSpecification {
  return {
    version: 8,
    name: 'Civic Light Cartography',
    sources: {
      'esri-light-gray-base': { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: '© Esri, OpenStreetMap contributors' },
      'esri-light-gray-ref': { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16 },
      'civic-grid': { type: 'geojson', data: buildGridGeoJson(city.center) },
      'city-boundary': { type: 'geojson', data: buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary) },
      'census-tracts': { type: 'geojson', data: officialTracts },
      'landsat-thermal': { type: 'geojson', data: landsatThermal },
      'ecostress-thermal': { type: 'geojson', data: ecostressThermal },
      'thermal-comparison': { type: 'geojson', data: thermalComparison },
      'civic-water': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'water') },
      'civic-parks': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'park') },
      'civic-corridors': { type: 'geojson', data: buildCartographyGeoJson(cartography, 'corridor') },
      'fallback-tracts': { type: 'geojson', data: buildFallbackTractsGeoJson(tracts, city.baselineMeanTempC, projectedTempByTractId) },
      'fallback-sensors': { type: 'geojson', data: buildFallbackSensorsGeoJson(sensors) },
      'fallback-reports': { type: 'geojson', data: buildFallbackReportsGeoJson(reports) },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#F1F5F9' } },
      { id: 'civic-grid-lines', type: 'line', source: 'civic-grid', paint: { 'line-color': '#E2E8F0', 'line-width': 1 } },
      { id: 'civic-water-fill', type: 'fill', source: 'civic-water', paint: { 'fill-color': '#DBEAFE', 'fill-outline-color': '#93C5FD' } },
      { id: 'civic-parks-fill', type: 'fill', source: 'civic-parks', paint: { 'fill-color': '#DCFCE7', 'fill-outline-color': '#86EFAC' } },
      { id: 'civic-corridors-fill', type: 'fill', source: 'civic-corridors', paint: { 'fill-color': '#CBD5E1' } },
      { id: 'esri-light-gray-base-tiles', type: 'raster', source: 'esri-light-gray-base', paint: { 'raster-opacity': 0.92 } },
      { id: 'esri-light-gray-ref-tiles', type: 'raster', source: 'esri-light-gray-ref', paint: { 'raster-opacity': 0.78 } },
      { id: 'city-boundary-fill', type: 'fill', source: 'city-boundary', layout: { visibility: 'visible' }, paint: { 'fill-color': '#2563EB', 'fill-opacity': 0.035 } },
      { id: 'census-tracts-fill', type: 'fill', source: 'census-tracts', layout: { visibility: 'visible' }, paint: { 'fill-color': ['interpolate', ['linear'], ['coalesce', ['get', 'equityIndex'], 0], 0, '#E0F2FE', 20, '#BAE6FD', 40, '#C4B5FD', 60, '#7C3AED'], 'fill-opacity': 0.34 } },
      { id: 'census-tracts-line', type: 'line', source: 'census-tracts', layout: { visibility: 'visible' }, paint: { 'line-color': '#94A3B8', 'line-width': 0.8, 'line-opacity': 0.55 } },
      { id: 'landsat-thermal-fill', type: 'fill', source: 'landsat-thermal', layout: { visibility: 'visible' }, paint: { 'fill-color': ['interpolate', ['linear'], ['coalesce', ['get', 'landsatSurfaceTempC'], 25], 20, '#38BDF8', 30, '#FDE047', 40, '#F97316', 50, '#DC2626'], 'fill-opacity': ['case', ['has', 'landsatSurfaceTempC'], 0.38, 0], 'fill-outline-color': '#FFFFFF' } },
      { id: 'ecostress-thermal-fill', type: 'fill', source: 'ecostress-thermal', layout: { visibility: 'visible' }, paint: { 'fill-color': ['interpolate', ['linear'], ['coalesce', ['get', 'ecostressSurfaceTempC'], 25], 20, '#67E8F9', 30, '#FDE68A', 40, '#FB923C', 50, '#B91C1C'], 'fill-opacity': ['case', ['has', 'ecostressSurfaceTempC'], 0.3, 0], 'fill-outline-color': '#FFFFFF' } },
      { id: 'thermal-comparison-fill', type: 'fill', source: 'thermal-comparison', layout: { visibility: 'visible' }, paint: { 'fill-color': ['match', ['get', 'thermalComparisonStatus'], 'spatially-consistent', '#14B8A6', 'seasonally-different', '#F59E0B', 'strongly-different', '#EF4444', '#CBD5E1'], 'fill-opacity': ['case', ['!=', ['get', 'thermalComparisonStatus'], 'missing'], 0.46, 0], 'fill-outline-color': '#FFFFFF' } },
      { id: 'fallback-tracts-fill', type: 'fill', source: 'fallback-tracts', layout: { visibility: 'none' }, paint: { 'fill-color': ['get', 'fillColor'], 'fill-opacity': 0.72, 'fill-outline-color': '#FFFFFF' } },
      { id: 'fallback-sensors-circle', type: 'circle', source: 'fallback-sensors', layout: { visibility: 'none' }, paint: { 'circle-radius': 5.5, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5 } },
      { id: 'fallback-reports-circle', type: 'circle', source: 'fallback-reports', layout: { visibility: 'none' }, paint: { 'circle-radius': 6.5, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#FFFFFF', 'circle-stroke-width': 1.5 } },
      { id: 'city-boundary-line', type: 'line', source: 'city-boundary', layout: { visibility: 'visible' }, paint: { 'line-color': '#1246C5', 'line-width': 4, 'line-opacity': 1, 'line-blur': 0.15, 'line-dasharray': [3, 1.4] } },
    ],
    center: city.center,
    zoom: city.zoom,
    pitch: mapExtrusion3D ? city.pitch : 0,
    bearing: mapExtrusion3D ? city.bearing : 0,
  };
}
