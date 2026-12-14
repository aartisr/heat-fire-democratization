import type { FeatureCollection, Geometry } from 'geojson';
import type {
  CitizenReport,
  CivicCartographyFeature,
  CityProfile,
  NeighborhoodTract,
  SensorNode,
} from '../../shared/schemas/heat.ts';

type Coordinate = [number, number];

function cross(o: Coordinate, a: Coordinate, b: Coordinate): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

function convexHull(points: Coordinate[]): Coordinate[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const unique = sorted.filter(
    (point, index) =>
      index === 0 || point[0] !== sorted[index - 1][0] || point[1] !== sorted[index - 1][1],
  );
  if (unique.length <= 2) return unique;

  const lower: Coordinate[] = [];
  for (const point of unique) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop();
    }
    lower.push(point);
  }

  const upper: Coordinate[] = [];
  for (const point of [...unique].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop();
    }
    upper.push(point);
  }

  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * Returns a city boundary from an authoritative polygon when available, or
 * derives a stable coverage boundary from the current tract geometries.
 * The fallback is deliberately data-driven so onboarding a new city requires
 * no renderer changes; replacing it with an official boundary is additive.
 */
export function buildCityBoundaryGeoJson(
  city: CityProfile,
  tracts: NeighborhoodTract[],
  authoritativeGeometry?: Geometry,
): FeatureCollection {
  const geometry = authoritativeGeometry ?? city.boundary?.geometry ?? (() => {
    const points = tracts.flatMap((tract) => tract.polygon.flat());
    const hull = convexHull(points);
    return hull.length >= 3
      ? { type: 'Polygon' as const, coordinates: [[...hull, hull[0]]] }
      : null;
  })();

  return {
    type: 'FeatureCollection',
    features: geometry
      ? [{
          type: 'Feature',
          properties: {
            cityId: city.id,
            cityName: city.name,
            sourceLabel: city.boundary?.sourceLabel ?? 'Derived from mapped tract coverage',
          },
          geometry,
        }]
      : [],
  };
}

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
