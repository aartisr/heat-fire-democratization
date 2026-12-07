import type { FeatureCollection } from 'geojson';
import type {
  CitizenReport,
  CivicCartographyFeature,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';

export function buildGridGeoJson(center: [number, number]): FeatureCollection {
  const [cLng, cLat] = center;
  const features: FeatureCollection['features'] = [];
  const step = 0.03;
  const span = 0.36;
  for (let d = -span; d <= span; d += step) {
    const lng = Number((cLng + d).toFixed(4));
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[lng, cLat - span], [lng, cLat + span]] } });
    const lat = Number((cLat + d).toFixed(4));
    features.push({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[cLng - span, lat], [cLng + span, lat]] } });
  }
  return { type: 'FeatureCollection', features };
}

export function buildCartographyGeoJson(features: CivicCartographyFeature[], kind: CivicCartographyFeature['kind']): FeatureCollection {
  return { type: 'FeatureCollection', features: features.filter((feature) => feature.kind === kind).map((feature) => ({ type: 'Feature', properties: { name: feature.name }, geometry: { type: 'Polygon', coordinates: feature.coordinates } })) };
}

function thermalHexColor(delta: number): string {
  if (delta <= -2) return '#0D9488';
  if (delta <= 0.5) return '#38BDF8';
  if (delta <= 2.5) return '#F59E0B';
  if (delta <= 4.3) return '#EA580C';
  return '#DC2626';
}

export function buildFallbackTractsGeoJson(tracts: NeighborhoodTract[], baselineMeanTempC: number, projectedTempByTractId?: Map<string, number>): FeatureCollection {
  return { type: 'FeatureCollection', features: tracts.map((tract) => ({ type: 'Feature', properties: { id: tract.id, name: tract.name, hvi: tract.heatVulnerabilityIndex, fillColor: thermalHexColor((projectedTempByTractId?.get(tract.id) ?? tract.landSurfaceTempC) - baselineMeanTempC) }, geometry: { type: 'Polygon', coordinates: tract.polygon } })) };
}

export function buildFallbackSensorsGeoJson(sensors: SensorNode[]): FeatureCollection {
  return { type: 'FeatureCollection', features: sensors.map((sensor) => ({ type: 'Feature', properties: { id: sensor.id, color: sensor.status === 'maintenance' ? '#D97706' : sensor.sensorType === 'community_iot' ? '#1D4ED8' : '#0F172A' }, geometry: { type: 'Point', coordinates: [sensor.lng, sensor.lat] } })) };
}

export function buildFallbackReportsGeoJson(reports: CitizenReport[]): FeatureCollection {
  return { type: 'FeatureCollection', features: reports.map((report) => ({ type: 'Feature', properties: { id: report.id, color: report.severity === 'extreme' ? '#B91C1C' : report.severity === 'high' ? '#D97706' : '#0284C7' }, geometry: { type: 'Point', coordinates: [report.lng, report.lat] } })) };
}
