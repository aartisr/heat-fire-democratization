import type { FeatureCollection, GeoJsonProperties, Geometry } from 'geojson';
import type {
  CitizenReport,
  CivicCartographyFeature,
  NeighborhoodTract,
  SensorNode,
  ThermalHotspotPoint,
} from '../../shared/schemas/heat.ts';

/** Convert tract geometry into normalized hotspot points for legacy deck.gl usage. */
export function extractHotspotsFromTractsGeoJson(
  tractsGeoJson?: FeatureCollection<Geometry, GeoJsonProperties>,
): ThermalHotspotPoint[] {
  if (!tractsGeoJson?.features?.length) return [];

  const points: Array<Omit<ThermalHotspotPoint, 'intensityWeight'>> = [];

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

    points.push({
      tractId: String(props.id ?? `tract-${points.length}`),
      name: String(props.name ?? 'Census Tract'),
      lng,
      lat,
      surfaceTempC: Number(props.landSurfaceTempC ?? 38),
      heatVulnerabilityIndex: Number(props.heatVulnerabilityIndex ?? 50),
    });
  }

  if (points.length === 0) return [];

  const minTemp = Math.min(...points.map((point) => point.surfaceTempC));
  const maxTemp = Math.max(...points.map((point) => point.surfaceTempC));
  const tempSpan = Math.max(0.5, maxTemp - minTemp);

  return points.map((point) => {
    const normalizedTemp = (point.surfaceTempC - minTemp) / tempSpan;
    const hviFactor = 0.65 + (point.heatVulnerabilityIndex / 100) * 0.35;
    return {
      ...point,
      intensityWeight: Number(
        Math.max(0.15, Math.min(1, (0.2 + normalizedTemp * 0.8) * hviFactor)).toFixed(3),
      ),
    };
  });
}

export function buildCivicGridGeoJson(center: [number, number]): FeatureCollection {
  const [cLng, cLat] = center;
  const features: FeatureCollection['features'] = [];
  const step = 0.03;
  const span = 0.36;

  for (let delta = -span; delta <= span; delta += step) {
    const lng = Number((cLng + delta).toFixed(4));
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: [[lng, cLat - span], [lng, cLat + span]] },
    });

    const lat = Number((cLat + delta).toFixed(4));
    features.push({
      type: 'Feature',
      properties: {},
      geometry: { type: 'LineString', coordinates: [[cLng - span, lat], [cLng + span, lat]] },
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
        geometry: { type: 'Polygon', coordinates: feature.coordinates },
      })),
  };
}

export function tractsToGeoJson(tracts: NeighborhoodTract[], baselineMeanTempC: number): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: tracts.map((tract) => {
      const delta = tract.landSurfaceTempC - baselineMeanTempC;
      const fillColor =
        delta <= -2 ? '#0D9488' : delta <= 0.5 ? '#38BDF8' : delta <= 2.5 ? '#F59E0B' : delta <= 4.3 ? '#EA580C' : '#DC2626';
      return {
        type: 'Feature',
        properties: {
          id: tract.id, name: tract.name, district: tract.district,
          landSurfaceTempC: tract.landSurfaceTempC, treeCanopyPct: tract.treeCanopyPct,
          heatVulnerabilityIndex: tract.heatVulnerabilityIndex,
          equityPriorityTier: tract.equityPriorityTier, fillColor,
        },
        geometry: { type: 'Polygon', coordinates: tract.polygon },
      };
    }),
  };
}

export function tractsToCanopyGeoJson(tracts: NeighborhoodTract[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: tracts.map((tract) => ({
      type: 'Feature',
      properties: {
        id: tract.id, name: tract.name, treeCanopyPct: tract.treeCanopyPct,
        color: tract.treeCanopyPct >= 22 ? '#0D9488' : tract.treeCanopyPct >= 13 ? '#14B8A6' : '#94A3B8',
        radius: Math.max(6, Math.min(18, Math.round(tract.treeCanopyPct * 0.55))),
      },
      geometry: { type: 'Point', coordinates: tract.centroid },
    })),
  };
}

export function sensorsToGeoJson(sensors: SensorNode[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: sensors.map((sensor) => ({
      type: 'Feature',
      properties: {
        id: sensor.id, tractId: sensor.tractId, label: sensor.label,
        sensorType: sensor.sensorType, currentTempC: sensor.currentTempC, status: sensor.status,
        color: sensor.status === 'maintenance' ? '#D97706' : sensor.sensorType === 'community_iot' ? '#1D4ED8' : '#0F172A',
      },
      geometry: { type: 'Point', coordinates: [sensor.lng, sensor.lat] },
    })),
  };
}

export function reportsToGeoJson(reports: CitizenReport[]): FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: reports.map((report) => ({
      type: 'Feature',
      properties: {
        id: report.id, tractId: report.tractId, neighborhood: report.neighborhood,
        severity: report.severity, surfaceContext: report.surfaceContext,
        ambientEstimateC: report.ambientEstimateC,
        color: report.severity === 'extreme' ? '#B91C1C' : report.severity === 'high' ? '#D97706' : '#0284C7',
      },
      geometry: { type: 'Point', coordinates: [report.lng, report.lat] },
    })),
  };
}
