import type { NeighborhoodTract, SensorNode } from '../../shared/schemas/heat.ts';

export type SensorTypeFilter = 'all' | 'community_iot' | 'municipal_station';

export interface InteractiveMapSensorFilterOption {
  id: SensorTypeFilter;
  label: string;
}

export function buildInteractiveMapLegendStats(
  tracts: NeighborhoodTract[],
  sensors: SensorNode[],
  minHviFilter: number,
) {
  return {
    denseCanopy: tracts.filter((tract) => tract.treeCanopyPct >= 22).length,
    moderateCanopy: tracts.filter((tract) => tract.treeCanopyPct >= 13 && tract.treeCanopyPct < 22).length,
    lowCanopy: tracts.filter((tract) => tract.treeCanopyPct < 13).length,
    visibleTracts: tracts.filter((tract) => tract.heatVulnerabilityIndex >= minHviFilter).length,
    communitySensors: sensors.filter((sensor) => sensor.sensorType === 'community_iot').length,
    municipalSensors: sensors.filter((sensor) => sensor.sensorType === 'municipal_station').length,
  };
}

export function hasCustomInteractiveMapLegendFilters(
  minHviFilter: number,
  layerOpacity: number,
  sensorTypeFilter: SensorTypeFilter,
) {
  return minHviFilter > 0 || Math.abs(layerOpacity - 0.78) > 0.02 || sensorTypeFilter !== 'all';
}

export function buildInteractiveMapSensorFilterOptions(
  sensorCount: number,
  communitySensorCount: number,
  municipalSensorCount: number,
): InteractiveMapSensorFilterOption[] {
  return [
    { id: 'all', label: `All (${sensorCount})` },
    { id: 'community_iot', label: `IoT (${communitySensorCount})` },
    { id: 'municipal_station', label: `City (${municipalSensorCount})` },
  ];
}
