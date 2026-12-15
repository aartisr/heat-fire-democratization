import type { FeatureCollection } from 'geojson';
import { useEffect } from 'react';
import type { Map as MapLibreMap, GeoJSONSource } from 'maplibre-gl';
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
import { MAP_SOURCE_IDS } from '../../shared/map/map-contracts.ts';

interface MapRef { current: MapLibreMap | null }

const source = (map: MapLibreMap, id: string) =>
  map.getSource(id) as GeoJSONSource | undefined;

export function useUrbanMapSources({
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
}: {
  mapRef: MapRef;
  mapReady: boolean;
  city: CityProfile;
  cartography: CivicCartographyFeature[];
  tracts: NeighborhoodTract[];
  sensors: SensorNode[];
  reports: CitizenReport[];
  projectedTempByTractId?: Map<string, number>;
  authoritativeBoundary?: Parameters<typeof buildCityBoundaryGeoJson>[2];
  officialTracts: FeatureCollection;
  landsatThermal: FeatureCollection;
  ecostressThermal: FeatureCollection;
  thermalComparison: FeatureCollection;
}) {
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    source(map, MAP_SOURCE_IDS.civicGrid)?.setData(buildGridGeoJson(city.center));
    source(map, MAP_SOURCE_IDS.cityBoundary)?.setData(
      buildCityBoundaryGeoJson(city, tracts, authoritativeBoundary),
    );
    source(map, MAP_SOURCE_IDS.censusTracts)?.setData(officialTracts);
    source(map, MAP_SOURCE_IDS.landsatThermal)?.setData(landsatThermal);
    source(map, MAP_SOURCE_IDS.ecostressThermal)?.setData(ecostressThermal);
    source(map, MAP_SOURCE_IDS.thermalComparison)?.setData(thermalComparison);
    source(map, MAP_SOURCE_IDS.civicWater)?.setData(buildCartographyGeoJson(cartography, 'water'));
    source(map, MAP_SOURCE_IDS.civicParks)?.setData(buildCartographyGeoJson(cartography, 'park'));
    source(map, MAP_SOURCE_IDS.civicCorridors)?.setData(buildCartographyGeoJson(cartography, 'corridor'));
    source(map, MAP_SOURCE_IDS.fallbackTracts)?.setData(
      buildFallbackTractsGeoJson(tracts, city.baselineMeanTempC, projectedTempByTractId),
    );
    source(map, MAP_SOURCE_IDS.fallbackSensors)?.setData(buildFallbackSensorsGeoJson(sensors));
    source(map, MAP_SOURCE_IDS.fallbackReports)?.setData(buildFallbackReportsGeoJson(reports));
  }, [
    authoritativeBoundary,
    cartography,
    city,
    ecostressThermal,
    landsatThermal,
    mapReady,
    mapRef,
    officialTracts,
    projectedTempByTractId,
    reports,
    sensors,
    thermalComparison,
    tracts,
  ]);
}
