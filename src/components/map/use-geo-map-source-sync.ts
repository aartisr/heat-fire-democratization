import { useEffect } from 'react';
import type { FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { CivicCartographyFeature } from '../../shared/schemas/heat.ts';
import { MAP_SOURCE_IDS } from '../../shared/map/map-contracts.ts';
import { buildCartographyGeoJson, buildCivicGridGeoJson } from './geo-map-builders.ts';

const source = (map: MapLibreMap, id: string) => map.getSource(id) as GeoJSONSource | undefined;

export function useGeoMapSourceSync({ map, mapReady, center, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson }: {
  map: MapLibreMap | null;
  mapReady: boolean;
  center: [number, number];
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  canopyGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
}) {
  useEffect(() => {
    if (!map || !mapReady) return;
    source(map, MAP_SOURCE_IDS.civicGrid)?.setData(buildCivicGridGeoJson(center));
    if (cartography) {
      source(map, MAP_SOURCE_IDS.civicWater)?.setData(buildCartographyGeoJson(cartography, 'water'));
      source(map, MAP_SOURCE_IDS.civicParks)?.setData(buildCartographyGeoJson(cartography, 'park'));
      source(map, MAP_SOURCE_IDS.civicCorridors)?.setData(buildCartographyGeoJson(cartography, 'corridor'));
    }
    if (tractsGeoJson) source(map, 'api-tracts')?.setData(tractsGeoJson);
    if (canopyGeoJson) source(map, 'api-canopy')?.setData(canopyGeoJson);
    if (sensorsGeoJson) source(map, 'api-sensors')?.setData(sensorsGeoJson);
    if (reportsGeoJson) source(map, 'api-reports')?.setData(reportsGeoJson);
  }, [map, mapReady, center, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson]);
}
