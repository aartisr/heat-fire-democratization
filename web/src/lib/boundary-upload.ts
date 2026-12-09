export const MAX_BOUNDARY_BYTES = 8_000_000;
export const MAX_BOUNDARY_FEATURES = 100_000;

export type BoundaryUploadPreview = {
  fileName: string | null;
  geometryType: string | null;
  featureCount: number | null;
  bounds: [number, number, number, number] | null;
  error: string | null;
};

export const EMPTY_BOUNDARY_PREVIEW: BoundaryUploadPreview = {
  fileName: null,
  geometryType: null,
  featureCount: null,
  bounds: null,
  error: null,
};

type Geometry = { type?: unknown; coordinates?: unknown };
type Feature = { type?: unknown; geometry?: Geometry | null };

function collectCoordinates(node: unknown, output: Array<[number, number]>): boolean {
  if (!Array.isArray(node)) return false;
  if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
    if (!Number.isFinite(node[0]) || !Number.isFinite(node[1])) return false;
    output.push([node[0], node[1]]);
    return true;
  }
  return node.length > 0 && node.every((item) => collectCoordinates(item, output));
}

export function inspectBoundaryGeojson(
  fileName: string,
  text: string,
  expectedBounds?: [number, number, number, number] | null,
): BoundaryUploadPreview {
  if (new TextEncoder().encode(text).byteLength > MAX_BOUNDARY_BYTES) {
    return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: "The boundary is larger than the 8 MB onboarding limit." };
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: "That file is not valid JSON." };
  }
  if (!payload || typeof payload !== "object") {
    return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: "The boundary must be a GeoJSON object." };
  }
  const geojson = payload as { type?: unknown; features?: unknown; geometry?: Geometry | null };
  const features: Feature[] = geojson.type === "FeatureCollection"
    ? Array.isArray(geojson.features) ? geojson.features.filter((item): item is Feature => Boolean(item && typeof item === "object")) : []
    : geojson.type === "Feature" ? [geojson as Feature] : [];
  if (!features.length || features.length > MAX_BOUNDARY_FEATURES) {
    return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: geojson.type === "Feature" || geojson.type === "FeatureCollection" ? "The boundary must contain between 1 and 100,000 features." : "GeoJSON must be a Feature or FeatureCollection." };
  }
  const coordinates: Array<[number, number]> = [];
  for (const feature of features) {
    const geometry = feature.geometry;
    if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) {
      return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: "Boundary features must use Polygon or MultiPolygon geometry." };
    }
    if (!collectCoordinates(geometry.coordinates, coordinates)) {
      return { ...EMPTY_BOUNDARY_PREVIEW, fileName, error: "Boundary coordinates must be finite numeric longitude/latitude pairs." };
    }
  }
  const xs = coordinates.map(([x]) => x);
  const ys = coordinates.map(([, y]) => y);
  const bounds: [number, number, number, number] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  if (expectedBounds && (bounds[0] < expectedBounds[0] || bounds[1] < expectedBounds[1] || bounds[2] > expectedBounds[2] || bounds[3] > expectedBounds[3])) {
    return { ...EMPTY_BOUNDARY_PREVIEW, fileName, bounds, error: "This boundary falls outside the selected city’s expected geographic envelope." };
  }
  return {
    fileName,
    geometryType: features.length === 1 ? String(features[0]?.geometry?.type) : "FeatureCollection",
    featureCount: features.length,
    bounds,
    error: null,
  };
}
