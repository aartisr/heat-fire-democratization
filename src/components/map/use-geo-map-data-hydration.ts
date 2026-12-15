import type { RefObject } from 'react';
import { useEffect } from 'react';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import type { FeatureCollection, Geometry, GeoJsonProperties } from 'geojson';
import {
  fetchCities,
  fetchCityCartography,
  fetchCityReports,
  fetchCitySensors,
  fetchCityTracts,
} from '../../shared/api/client.ts';
import type { CityId, CivicCartographyFeature } from '../../shared/schemas/heat.ts';
import {
  buildCartographyGeoJson,
  reportsToGeoJson,
  sensorsToGeoJson,
  tractsToCanopyGeoJson,
  tractsToGeoJson,
} from './geo-map-builders.ts';

const source = (map: MapLibreMap, id: string) => map.getSource(id) as GeoJSONSource | undefined;

export function useGeoMapDataHydration({
  map,
  mapReady,
  cityId,
  cartography,
  tractsGeoJson,
  canopyGeoJson,
  sensorsGeoJson,
  reportsGeoJson,
  onError,
}: {
  map: MapLibreMap | null;
  mapReady: boolean;
  cityId?: CityId;
  cartography?: CivicCartographyFeature[];
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  canopyGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  sensorsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  reportsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>;
  onError: RefObject<((error: Error) => void) | undefined>;
}) {
  useEffect(() => {
    if (!map || !mapReady || !cityId) return;
    let cancelled = false;
    const load = async () => {
      const [cartographyResult, citiesResult, tractsResult, sensorsResult, reportsResult] = await Promise.allSettled([
        fetchCityCartography(cityId), fetchCities(), fetchCityTracts(cityId), fetchCitySensors(cityId), fetchCityReports(cityId),
      ]);
      if (cancelled) return;
      if (cartographyResult.status === 'fulfilled' && !cartography) {
        source(map, 'civic-water')?.setData(buildCartographyGeoJson(cartographyResult.value, 'water'));
        source(map, 'civic-parks')?.setData(buildCartographyGeoJson(cartographyResult.value, 'park'));
        source(map, 'civic-corridors')?.setData(buildCartographyGeoJson(cartographyResult.value, 'corridor'));
      }
      if (tractsResult.status === 'fulfilled' && citiesResult.status === 'fulfilled' && !tractsGeoJson) {
        const baseline = citiesResult.value.find((city) => city.id === cityId)?.baselineMeanTempC ?? 38;
        source(map, 'api-tracts')?.setData(tractsToGeoJson(tractsResult.value, baseline));
        if (!canopyGeoJson) source(map, 'api-canopy')?.setData(tractsToCanopyGeoJson(tractsResult.value));
      }
      if (sensorsResult.status === 'fulfilled' && !sensorsGeoJson) source(map, 'api-sensors')?.setData(sensorsToGeoJson(sensorsResult.value));
      if (reportsResult.status === 'fulfilled' && !reportsGeoJson) source(map, 'api-reports')?.setData(reportsToGeoJson(reportsResult.value));
    };
    void load().catch((error: unknown) => { if (!cancelled && error instanceof Error) onError.current?.(error); });
    return () => { cancelled = true; };
  }, [map, mapReady, cityId, cartography, tractsGeoJson, canopyGeoJson, sensorsGeoJson, reportsGeoJson, onError]);
}
