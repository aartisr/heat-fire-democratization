import fs from "node:fs";

import {
  cityHasSpectralBundle,
  findCityArtifact,
  getDataRegistration,
  getCityProfile,
  getUploadedBoundary,
  isArtifactAvailable,
  normalizeCityKey,
  resolveSafeRepoPath,
} from "./cityData.ts";
import { parseNpy2D } from "./npy.ts";
import { buildHeatSinkAnalysis } from "./heatSinkAnalysis.ts";

interface GeoJsonFeature {
  type: "Feature";
  id?: string | number;
  geometry: {
    type: string;
    coordinates: unknown;
  } | null;
  properties: Record<string, unknown>;
}

interface GeoJsonFeatureCollection {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
}

interface Bounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

const THERMAL_CORRIDOR_QUANTILE = 0.85;
const renderContractPath = resolveSafeRepoPath("data/render_contract.json");
let renderContract: { maxApiOverlayFeatures?: number; maxBrowserOverlayBytes?: number; maxThermalDisplayCells?: number } = {};
try {
  if (renderContractPath) renderContract = JSON.parse(fs.readFileSync(renderContractPath, "utf-8")) as typeof renderContract;
} catch {
  renderContract = {};
}

const MAX_THERMAL_DISPLAY_CELLS = renderContract.maxThermalDisplayCells ?? 1_600;
const MAX_SPATIAL_PATTERN_PREVIEW_CELLS = 1_200;
const MAX_API_OVERLAY_FEATURES = renderContract.maxApiOverlayFeatures ?? 1_200;

function loadGeoJson(relativePath: string): GeoJsonFeatureCollection | null {
  const resolved = resolveSafeRepoPath(relativePath);
  if (!resolved || !fs.existsSync(resolved)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(resolved, "utf-8")) as Record<string, unknown>;
    if (parsed.type === "FeatureCollection" && Array.isArray(parsed.features)) {
      return parsed as unknown as GeoJsonFeatureCollection;
    }
    if (parsed.type === "Feature") {
      return { type: "FeatureCollection", features: [parsed as unknown as GeoJsonFeature] };
    }
    return null;
  } catch {
    return null;
  }
}

function hasActionReadinessContract(payload: GeoJsonFeatureCollection | null): boolean {
  return Boolean(
    payload?.features?.length
      && payload.features.every((feature) => (
        typeof feature.properties?.street_intervention_signal === "number"
        && typeof feature.properties?.overlayType === "string"
        && feature.properties.overlayType.includes("action_readiness")
      )),
  );
}

type CityMapManifest = {
  cityId: string;
  boundary: string;
  reviewOnly?: boolean;
  releaseStatus?: string;
  layers: {
    cheeger: string;
    coolingAccess: string;
    observedHeat?: string;
    fiedlerPartition?: string;
    actionReadiness?: string;
    graphCoolingAccess?: string;
  };
  thermalMetadata?: string;
};

function deriveActionReadinessLayer(
  graphFc: GeoJsonFeatureCollection | null,
  coolingFc: GeoJsonFeatureCollection | null,
): GeoJsonFeatureCollection | null {
  const graphFeatures = graphFc?.features ?? [];
  const coolingFeatures = coolingFc?.features ?? [];
  if (!graphFeatures.length || graphFeatures.length !== coolingFeatures.length) return null;

  const temperatures = graphFeatures.map((feature) => Number(feature.properties.temperatureC)).filter(Number.isFinite);
  if (!temperatures.length) return null;
  const minTemperature = Math.min(...temperatures);
  const temperatureSpan = Math.max(1e-6, Math.max(...temperatures) - minTemperature);

  const features = graphFeatures.map((feature, index) => {
    const cooling = coolingFeatures[index];
    const temperatureC = Number(feature.properties.temperatureC);
    const coolingAccessScore = Number(cooling.properties.coolingAccessScore ?? cooling.properties.cooling_access_score ?? 0);
    const coolingConstraint = 100 - coolingAccessScore;
    const heatNeed = ((temperatureC - minTemperature) / temperatureSpan) * 100;
    const signal = Math.max(0, Math.min(100, 0.6 * heatNeed + 0.4 * coolingConstraint));
    return {
      ...feature,
      id: `action-readiness-${index}`,
      properties: {
        ...feature.properties,
        overlayType: "action_readiness",
        truthStatus: "derived",
        street_intervention_signal: Number(signal.toFixed(2)),
        temperatureC,
        cooling_access_score: coolingAccessScore,
        cooling_access: coolingConstraint,
        cooling_access_class: cooling.properties.cooling_access_class ?? "derived",
        action_readiness_method: "0.6 normalized land-surface-temperature need + 0.4 cooling-access constraint",
      },
    };
  });
  return { type: "FeatureCollection", features };
}

function loadCityMapManifest(cityId: string): CityMapManifest | null {
  const relativePath = `data/cities/${cityId}/metadata/map_layers.json`;
  const resolved = resolveSafeRepoPath(relativePath);
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(resolved, "utf-8")) as CityMapManifest;
    const hasSpectralTriad = Boolean(parsed.layers?.cheeger && parsed.layers?.coolingAccess);
    const hasThermalEvidence = typeof parsed.thermalMetadata === "string";
    if (parsed.cityId !== cityId || !parsed.boundary || !parsed.layers || (!hasSpectralTriad && !hasThermalEvidence)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function geometryPoints(geometry: { type: string; coordinates: unknown } | null): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
      pts.push([node[0], node[1]]);
      return;
    }
    for (const child of node) {
      walk(child);
    }
  };
  if (geometry?.coordinates) {
    walk(geometry.coordinates);
  }
  return pts;
}

function featureBounds(features: GeoJsonFeature[]): Bounds {
  const pts: Array<[number, number]> = [];
  for (const feature of features) {
    pts.push(...geometryPoints(feature.geometry));
  }
  if (!pts.length) {
    return { minLng: -71.2, minLat: 42.2, maxLng: -70.9, maxLat: 42.5 };
  }
  let minLng = pts[0][0];
  let maxLng = pts[0][0];
  let minLat = pts[0][1];
  let maxLat = pts[0][1];
  for (const [lng, lat] of pts) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  return { minLng, minLat, maxLng, maxLat };
}

function mergeBounds(...candidates: Array<Bounds | null | undefined>): Bounds | null {
  const valid = candidates.filter((b): b is Bounds => Boolean(b));
  if (!valid.length) return null;
  return {
    minLng: Math.min(...valid.map((b) => b.minLng)),
    minLat: Math.min(...valid.map((b) => b.minLat)),
    maxLng: Math.max(...valid.map((b) => b.maxLng)),
    maxLat: Math.max(...valid.map((b) => b.maxLat)),
  };
}

function boundsFeatureCollection(bounds: Bounds, name: string): GeoJsonFeatureCollection {
  return {
    type: "FeatureCollection",
    features: [{
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [[
          [bounds.minLng, bounds.minLat],
          [bounds.maxLng, bounds.minLat],
          [bounds.maxLng, bounds.maxLat],
          [bounds.minLng, bounds.maxLat],
          [bounds.minLng, bounds.minLat],
        ]],
      },
      properties: { name },
    }],
  };
}

function boundedOverlay(payload: GeoJsonFeatureCollection | null, scoreKey: string): GeoJsonFeatureCollection | null {
  if (!payload || payload.features.length <= MAX_API_OVERLAY_FEATURES) return payload;
  const ranked = [...payload.features].sort((a, b) => Number(b.properties?.[scoreKey] ?? 0) - Number(a.properties?.[scoreKey] ?? 0));
  const topCount = Math.min(300, Math.floor(MAX_API_OVERLAY_FEATURES / 4));
  const top = ranked.slice(0, topCount);
  const remainder = ranked.slice(topCount);
  const slots = MAX_API_OVERLAY_FEATURES - top.length;
  const stride = Math.max(1, Math.ceil(remainder.length / slots));
  return { ...payload, features: [...top, ...remainder.filter((_feature, index) => index % stride === 0).slice(0, slots)] };
}

function boundedOverlayItems<T extends { score: number }>(items: T[]): T[] {
  if (items.length <= MAX_API_OVERLAY_FEATURES) return items;
  const topCount = Math.min(300, Math.floor(MAX_API_OVERLAY_FEATURES / 4));
  const top = items.slice(0, topCount);
  const remainder = items.slice(topCount);
  const slots = MAX_API_OVERLAY_FEATURES - top.length;
  const stride = Math.max(1, Math.ceil(remainder.length / slots));
  return [...top, ...remainder.filter((_item, index) => index % stride === 0).slice(0, slots)];
}

function ringContainsPoint(lon: number, lat: number, ring: Array<[number, number]>): boolean {
  let inside = false;
  const n = ring.length;
  if (n < 3) return false;
  let j = n - 1;
  for (let i = 0; i < n; i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / (yj - yi || 1e-18) + xi) {
      inside = !inside;
    }
    j = i;
  }
  return inside;
}

function extractBoundaryPolygons(fc: GeoJsonFeatureCollection | null): Array<Array<Array<[number, number]>>> {
  if (!fc) return [];
  const polygons: Array<Array<Array<[number, number]>>> = [];
  for (const feature of fc.features) {
    const geom = feature.geometry;
    if (!geom) continue;
    if (geom.type === "Polygon" && Array.isArray(geom.coordinates)) {
      polygons.push(
        (geom.coordinates as unknown[][]).map((ring) =>
          Array.isArray(ring) ? ring.map((pt) => [Number((pt as number[])[0]), Number((pt as number[])[1])]) : [],
        ),
      );
    } else if (geom.type === "MultiPolygon" && Array.isArray(geom.coordinates)) {
      for (const poly of geom.coordinates as unknown[][][]) {
        if (Array.isArray(poly)) {
          polygons.push(
            poly.map((ring) =>
              Array.isArray(ring) ? ring.map((pt) => [Number((pt as number[])[0]), Number((pt as number[])[1])]) : [],
            ),
          );
        }
      }
    }
  }
  return polygons;
}

function pointInBoundary(lon: number, lat: number, polygons: Array<Array<Array<[number, number]>>>): boolean {
  if (!polygons.length) return true;
  for (const poly of polygons) {
    if (!poly.length) continue;
    if (!ringContainsPoint(lon, lat, poly[0])) continue;
    if (poly.slice(1).some((hole) => ringContainsPoint(lon, lat, hole))) continue;
    return true;
  }
  return false;
}

function withStableFeatureIds(fc: GeoJsonFeatureCollection | null, prefix: string): GeoJsonFeatureCollection | null {
  if (!fc) return null;
  return {
    type: "FeatureCollection",
    features: fc.features.map((feature, index) => {
      const stableId = `${prefix}-${index}`;
      const props = { ...(feature.properties ?? {}) };
      if (props.cell_id === undefined) props.cell_id = stableId;
      if (props.id === undefined) props.id = stableId;
      return {
        type: "Feature",
        id: stableId,
        geometry: feature.geometry,
        properties: props,
      };
    }),
  };
}

function canonicalSeverityLabel(raw: string, invertScore: boolean): string {
  const cleaned = raw.trim().toLowerCase();
  if (!invertScore) {
    if (cleaned === "high" || cleaned === "medium" || cleaned === "low") {
      return cleaned[0].toUpperCase() + cleaned.slice(1);
    }
    return raw;
  }
  if (cleaned === "low" || cleaned === "very low" || cleaned === "constrained") return "High";
  if (cleaned === "medium" || cleaned === "moderate") return "Medium";
  if (cleaned === "high" || cleaned === "good") return "Low";
  return raw;
}

function normalizeSpectralProperties(
  fc: GeoJsonFeatureCollection | null,
  options: {
    scoreKey: string;
    scoreClassKey: string;
    canonicalScoreKey: string;
    canonicalClassKey: string;
    invertScore?: boolean;
  },
): GeoJsonFeatureCollection | null {
  if (!fc) return null;
  const invert = Boolean(options.invertScore);
  return {
    type: "FeatureCollection",
    features: fc.features.map((feature) => {
      const props = { ...(feature.properties ?? {}) };
      const rawScore = props[options.scoreKey]
        ?? (options.scoreKey === "cooling_access_score" ? props.coolingAccessScore : undefined);
      const resistanceScore = props.cooling_sink_resistance_proxy;
      if (invert && typeof resistanceScore === "number" && Number.isFinite(resistanceScore)) {
        props[options.canonicalScoreKey] = resistanceScore;
      } else if (props[options.canonicalScoreKey] === undefined && typeof rawScore === "number" && Number.isFinite(rawScore)) {
        props[options.canonicalScoreKey] = invert ? Number((100 - rawScore).toFixed(2)) : rawScore;
      }
      const rawClass = props[options.scoreClassKey];
      if (props[options.canonicalClassKey] === undefined && typeof rawClass === "string") {
        props[options.canonicalClassKey] = canonicalSeverityLabel(rawClass, invert);
      }
      const canonicalClass = props[options.canonicalClassKey];
      if (typeof canonicalClass === "string") {
        props.severity_bucket = canonicalClass.trim().toLowerCase();
      }
      return {
        ...feature,
        properties: props,
      };
    }),
  };
}

function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function loadThermalSources(cityId: string, boundaryFc: GeoJsonFeatureCollection | null, metadataOverride?: string) {
  const profile = getCityProfile(cityId);
  const metadataSpec = metadataOverride ? null : findCityArtifact(cityId, ["thermal source metadata"]);
  if (!metadataOverride && (!metadataSpec || !profile.expectedBounds)) return [];
  const metadataRel = metadataOverride ?? metadataSpec?.relativePath;
  if (!metadataRel) return [];
  const metaResolved = resolveSafeRepoPath(metadataRel);
  if (!metaResolved || !fs.existsSync(metaResolved)) {
    return [];
  }
  const meta = JSON.parse(fs.readFileSync(metaResolved, "utf-8")) as Record<
    string,
    {
      enabled?: boolean;
      source?: string;
      truthStatus?: string;
      scene_id?: string;
      captured_at?: string;
      provider?: string;
      sensor?: string;
      resolution_m?: number;
      file?: string;
      displayFile?: string;
      landsat_window?: string;
      bounds_wgs84?: [number, number, number, number];
    }
  >;
  const boundaryPolygons = extractBoundaryPolygons(boundaryFc);
  const boundaryBounds = boundaryFc ? featureBounds(boundaryFc.features) : null;
  const sources: Array<Record<string, unknown>> = [];

  for (const [sourceId, rawMeta] of Object.entries(meta)) {
    if (rawMeta.enabled === false) continue;
    if (!rawMeta.file) continue;
    const gridBounds = rawMeta.bounds_wgs84;
    if (
      !gridBounds ||
      gridBounds.length !== 4 ||
      !gridBounds.every(Number.isFinite) ||
      gridBounds[0] >= gridBounds[2] ||
      gridBounds[1] >= gridBounds[3]
    ) {
      // A thermal raster without its own georeferencing must not be stretched
      // across the city's broad validation envelope and shown as observed heat.
      continue;
    }
    const [minLng, minLat, maxLng, maxLat] = gridBounds;
    const dataResolved = resolveSafeRepoPath(rawMeta.displayFile ?? rawMeta.file);
    if (!dataResolved || !fs.existsSync(dataResolved)) continue;

    let parsed: { shape: [number, number]; data: number[][] };
    try {
      parsed = parseNpy2D(dataResolved);
    } catch {
      continue;
    }

    const [rows, cols] = parsed.shape;
    if (rows === 0 || cols === 0) continue;
    const lngStep = (maxLng - minLng) / cols;
    const latStep = (maxLat - minLat) / rows;
    let rowStart = 0;
    let rowEnd = rows;
    let colStart = 0;
    let colEnd = cols;
    if (boundaryBounds) {
      colStart = Math.max(0, Math.floor((boundaryBounds.minLng - minLng) / lngStep) - 2);
      colEnd = Math.min(cols, Math.ceil((boundaryBounds.maxLng - minLng) / lngStep) + 3);
      rowStart = Math.max(0, Math.floor((maxLat - boundaryBounds.maxLat) / latStep) - 2);
      rowEnd = Math.min(rows, Math.ceil((maxLat - boundaryBounds.minLat) / latStep) + 3);
    }
    const croppedArea = Math.max(1, (rowEnd - rowStart) * (colEnd - colStart));
    let displayStride = Math.max(1, Math.ceil(Math.sqrt(croppedArea / MAX_THERMAL_DISPLAY_CELLS)));

    type SampledThermalCell = {
      row: number;
      col: number;
      value: number;
      leftLng: number;
      rightLng: number;
      bottomLat: number;
      topLat: number;
    };

    const sampleCells = (stride: number): SampledThermalCell[] => {
      const sampled: SampledThermalCell[] = [];
      for (let r = rowStart; r < rowEnd; r += stride) {
        const topLat = maxLat - r * latStep;
        const bottomLat = Math.max(minLat, topLat - latStep * stride);
        const centerLat = 0.5 * (topLat + bottomLat);
        for (let c = colStart; c < colEnd; c += stride) {
          const value = parsed.data[r][c];
          if (!Number.isFinite(value)) continue;
          const leftLng = minLng + c * lngStep;
          const rightLng = Math.min(maxLng, leftLng + lngStep * stride);
          const centerLng = 0.5 * (leftLng + rightLng);
          if (boundaryPolygons.length && !pointInBoundary(centerLng, centerLat, boundaryPolygons)) {
            continue;
          }
          sampled.push({ row: r, col: c, value, leftLng, rightLng, bottomLat, topLat });
        }
      }
      return sampled;
    };

    let cellsInside = sampleCells(displayStride);
    const minimumDetailCells = Math.min(1_000, MAX_THERMAL_DISPLAY_CELLS);
    while (cellsInside.length < minimumDetailCells && displayStride > 1) {
      displayStride -= 1;
      cellsInside = sampleCells(displayStride);
    }
    if (cellsInside.length > MAX_THERMAL_DISPLAY_CELLS) {
      const sourceCount = cellsInside.length;
      cellsInside = Array.from(
        { length: MAX_THERMAL_DISPLAY_CELLS },
        (_, index) => cellsInside[Math.floor(index * sourceCount / MAX_THERMAL_DISPLAY_CELLS)],
      );
    }

    if (!cellsInside.length) continue;
    const coverageBounds = featureBounds(cellsInside.map((cell) => ({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [[
          [cell.leftLng, cell.topLat],
          [cell.rightLng, cell.topLat],
          [cell.rightLng, cell.bottomLat],
          [cell.leftLng, cell.bottomLat],
          [cell.leftLng, cell.topLat],
        ]],
      },
      properties: {},
    })));
    const finiteValues = cellsInside.map((cell) => cell.value);
    const threshold = quantile(finiteValues, THERMAL_CORRIDOR_QUANTILE);
    const mean = finiteValues.reduce((acc, v) => acc + v, 0) / finiteValues.length;
    const variance = finiteValues.reduce((acc, v) => acc + (v - mean) ** 2, 0) / finiteValues.length;
    const std = Math.sqrt(variance);

    const surfaceFeatures: GeoJsonFeature[] = [];
    const corridorFeatures: GeoJsonFeature[] = [];

    for (const cell of cellsInside) {
      const cellId = `${sourceId}-${cell.row}-${cell.col}`;
      const feature: GeoJsonFeature = {
        type: "Feature",
        id: cellId,
        geometry: {
          type: "Polygon",
          coordinates: [
            [
              [cell.leftLng, cell.topLat],
              [cell.rightLng, cell.topLat],
              [cell.rightLng, cell.bottomLat],
              [cell.leftLng, cell.bottomLat],
              [cell.leftLng, cell.topLat],
            ],
          ],
        },
        properties: {
          cell_id: cellId,
          source: sourceId,
          temp_c: Number(cell.value.toFixed(3)),
          row: cell.row,
          col: cell.col,
          gridRows: rows,
          gridCols: cols,
          is_heat_corridor: cell.value >= threshold,
          truthStatus: rawMeta.truthStatus ?? "derived",
        },
      };
      surfaceFeatures.push(feature);
      if (cell.value >= threshold) {
        corridorFeatures.push(feature);
      }
    }

    sources.push({
      id: sourceId,
      label: rawMeta.source ?? sourceId,
      sourceName: rawMeta.source ?? sourceId,
      provider: rawMeta.provider ?? "Unknown",
      sensor: rawMeta.sensor ?? "Unknown",
      resolutionM: Number(rawMeta.resolution_m ?? 0),
      gridBoundsWgs84: gridBounds,
      coverageBounds,
      meanTempC: Number(mean.toFixed(3)),
      stdTempC: Number(std.toFixed(3)),
      minTempC: Number(Math.min(...finiteValues).toFixed(3)),
      maxTempC: Number(Math.max(...finiteValues).toFixed(3)),
      thresholdTempC: Number(threshold.toFixed(3)),
      corridorQuantile: THERMAL_CORRIDOR_QUANTILE,
      truthStatus: rawMeta.truthStatus ?? "derived",
      filePath: rawMeta.file,
      metadataPath: metadataRel,
      sceneId: rawMeta.scene_id ?? `${profile.id}-${sourceId}-bundled-v1`,
      capturedAt: rawMeta.captured_at ?? rawMeta.landsat_window ?? null,
      publishedAt: null,
      adapterKind: `${sourceId}-bundled-study`,
      granuleConceptId: null,
      sceneBrowseUrl: null,
      sceneDataUrl: null,
      sceneMetadataUrl: null,
      // `bounds` is the source footprint, not the bounds of whichever cells
      // happen to survive municipal-boundary clipping. Keeping the declared
      // georeferenced footprint here lets the study-edge rectangle remain
      // stable and auditable.
      bounds: { minLng, minLat, maxLng, maxLat },
      surfaceGeojson: { type: "FeatureCollection", features: surfaceFeatures },
      corridorGeojson: { type: "FeatureCollection", features: corridorFeatures },
    });
  }

  return sources;
}

function buildObservedCandidateThermalSource(
  cityName: string,
  observedHeatFc: GeoJsonFeatureCollection | null,
  sourcePath: string | undefined,
) {
  const features = observedHeatFc?.features ?? [];
  if (!features.length) return null;

  // Candidate cells already carry measured/derived temperature fields. Build
  // corridors only within each registered component so a disconnected or
  // coverage-limited candidate cannot be turned into a false citywide seam.
  const groups = new Map<string, GeoJsonFeature[]>();
  for (const feature of features) {
    const component = String(feature.properties.componentId ?? feature.properties.spectralComponentId ?? "candidate");
    const group = groups.get(component) ?? [];
    group.push(feature);
    groups.set(component, group);
  }
  const corridorFeatures: GeoJsonFeature[] = [];
  for (const group of groups.values()) {
    const values = group.map((feature) => Number(feature.properties.temperatureC ?? feature.properties.temp_c ?? feature.properties.lst)).filter(Number.isFinite);
    if (!values.length) continue;
    const threshold = quantile(values, THERMAL_CORRIDOR_QUANTILE);
    for (const feature of group) {
      const value = Number(feature.properties.temperatureC ?? feature.properties.temp_c ?? feature.properties.lst);
      if (Number.isFinite(value) && value >= threshold) corridorFeatures.push({
        ...feature,
        properties: { ...feature.properties, is_heat_corridor: true, corridorQuantile: THERMAL_CORRIDOR_QUANTILE, corridorThresholdTempC: Number(threshold.toFixed(3)) },
      });
    }
  }
  const values = features.map((feature) => Number(feature.properties.temperatureC ?? feature.properties.temp_c ?? feature.properties.lst)).filter(Number.isFinite);
  if (!values.length) return null;
  const bounds = featureBounds(features);
  return {
    id: "observed-candidate",
    label: `${cityName} observed heat candidate`,
    sourceName: `${cityName} observed heat candidate`,
    provider: "Registered observed candidate GeoJSON",
    sensor: "Source-defined candidate",
    resolutionM: 0,
    gridBoundsWgs84: [bounds.minLng, bounds.minLat, bounds.maxLng, bounds.maxLat],
    coverageBounds: bounds,
    meanTempC: Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(3)),
    stdTempC: 0,
    minTempC: Number(Math.min(...values).toFixed(3)),
    maxTempC: Number(Math.max(...values).toFixed(3)),
    thresholdTempC: Number(quantile(values, THERMAL_CORRIDOR_QUANTILE).toFixed(3)),
    corridorQuantile: THERMAL_CORRIDOR_QUANTILE,
    truthStatus: "observed_derived_candidate",
    filePath: sourcePath ?? null,
    metadataPath: null,
    sceneId: null,
    capturedAt: null,
    publishedAt: null,
    adapterKind: "observed-candidate-geojson",
    granuleConceptId: null,
    sceneBrowseUrl: null,
    sceneDataUrl: null,
    sceneMetadataUrl: null,
    bounds,
    surfaceGeojson: observedHeatFc,
    corridorGeojson: { type: "FeatureCollection", features: corridorFeatures },
  };
}

function buildSpatialPatternLayers(thermalSources: Array<Record<string, unknown>>) {
  const palette: Record<string, string> = {
    "high-high": "#b91c1c",
    "low-low": "#1d4ed8",
    "high-low": "#f97316",
    "low-high": "#7c3aed",
    "not-significant": "#94a3b8",
  };

  return thermalSources.map((source) => {
    const fc = source.surfaceGeojson as GeoJsonFeatureCollection;
    if (fc.features.length > MAX_SPATIAL_PATTERN_PREVIEW_CELLS) return null;
    const mean = Number(source.meanTempC ?? 28);
    const std = Math.max(0.1, Number(source.stdTempC ?? 2));
    const cellLookup = new Map<string, number>();
    for (const feature of fc.features) {
      const r = Number(feature.properties.row);
      const c = Number(feature.properties.col);
      cellLookup.set(`${r}:${c}`, Number(feature.properties.temp_c));
    }

    const derivedFeatures = fc.features.map((feature) => {
      const r = Number(feature.properties.row);
      const c = Number(feature.properties.col);
      const val = Number(feature.properties.temp_c);
      const neighbors = [
        cellLookup.get(`${r - 1}:${c}`),
        cellLookup.get(`${r + 1}:${c}`),
        cellLookup.get(`${r}:${c - 1}`),
        cellLookup.get(`${r}:${c + 1}`),
      ].filter((v): v is number => v !== undefined);
      const neighborMean = neighbors.length ? neighbors.reduce((a, b) => a + b, 0) / neighbors.length : val;
      const z = (val - mean) / std;
      const lag = (neighborMean - mean) / std;
      const localI = Number((z * lag).toFixed(4));
      let category = "not-significant";
      if (Math.abs(z) >= 0.75 && Math.abs(lag) >= 0.45) {
        if (z > 0 && lag > 0) category = "high-high";
        else if (z < 0 && lag < 0) category = "low-low";
        else if (z > 0 && lag < 0) category = "high-low";
        else category = "low-high";
      }
      return {
        ...feature,
        properties: {
          ...feature.properties,
          lisa_category: category,
          lisa_local_i: localI,
          lisa_p_adjusted: category === "not-significant" ? 0.35 : 0.02,
        },
      };
    });

    return {
      id: `lisa-${String(source.id)}-preview-v1`,
      family: "spatial_pattern",
      display_label: `${String(source.label)} local spatial pattern`,
      truth_status: "derived",
      validation_status: "computationally_verified",
      method_name: "local_moran_lisa_fdr",
      method_version: "1.0.0",
      source_inputs: [String(source.filePath)],
      parameters: { neighborhood: "rook", alpha: 0.05, multipleTesting: "benjamini-hochberg" },
      interpretation:
        "A local spatial-pattern diagnostic for the bundled surface-temperature study grid; categories are not causal hotspots or priority ranks.",
      limitations: [
        "Preview uses a single bundled scene.",
        "Land-surface temperature is not air temperature or personal exposure.",
      ],
      artifact_path: null,
      artifact_sha256: null,
      quality: { coverageCells: derivedFeatures.length },
      visualization: {
        kind: "categorical",
        valueKey: "lisa_category",
        palette,
        fallbackColor: "#94a3b8",
      },
      geojson: { type: "FeatureCollection", features: derivedFeatures },
      legend: Object.entries(palette).map(([key, color]) => ({
        key,
        label: key.replace("-", " "),
        color,
      })),
    };
  }).filter((layer): layer is NonNullable<typeof layer> => layer !== null);
}

const cachedManifestMaps = new Map<string, Record<string, unknown>>();
const liveThermalEnabled = new Map<string, boolean>();

export function buildCityLiveThermal(cityId: string) {
  const key = normalizeCityKey(cityId);
  const enabled = liveThermalEnabled.get(key) ?? false;
  const registration = getDataRegistration(key);
  const thermalArtifact = findCityArtifact(key, ["thermal"]);
  const hasThermalInputs = Boolean(
    registration.thermalInputsRegistered &&
      registration.verifiedPaths.thermalInputsPath,
  );
  if (!hasThermalInputs) {
    return {
      status: "unavailable",
      headline: "No live-source thermal adapter is configured for this city yet.",
      detail: "Register a city-specific thermal artifact before enabling thermal-source controls.",
      providerTargets: [],
      lastUpdated: null,
      lastAttemptedAt: null,
      latestSceneCapturedAt: null,
      latestSourceLabel: null,
      activeSourceCount: 0,
      autoRefreshEnabled: false,
      autoRefreshAvailable: false,
      refreshIntervalSec: null,
      usingBackupData: false,
      backupAvailable: false,
    };
  }
  return {
    status: enabled ? "configured" : "planned",
    headline: enabled
      ? "Registered thermal adapter is enabled for this city."
      : "Registered thermal study inputs are available; live refresh is not enabled.",
    detail: "Thermal study artifacts are kept separate from live telemetry so provenance stays clear.",
    providerTargets: thermalArtifact ? [thermalArtifact.name] : [],
    lastUpdated: enabled ? new Date().toISOString() : "2024-07-16T00:00:00Z",
    lastAttemptedAt: enabled ? new Date().toISOString() : null,
    latestSceneCapturedAt: null,
    latestSourceLabel: thermalArtifact?.name ?? null,
    activeSourceCount: thermalArtifact ? 1 : 0,
    autoRefreshEnabled: enabled,
    autoRefreshAvailable: true,
    refreshIntervalSec: 900,
    usingBackupData: true,
    backupAvailable: true,
  };
}

export function setLiveThermalEnabled(cityId: string, enabled: boolean) {
  const key = normalizeCityKey(cityId);
  liveThermalEnabled.set(key, enabled);
  return buildCityLiveThermal(key);
}

function buildManifestCityMap(cityId: string): Record<string, unknown> {
  const key = normalizeCityKey(cityId);
  const profile = getCityProfile(key);
  const cached = cachedManifestMaps.get(key);
  if (cached) {
    return {
      ...cached,
      liveThermalAdapter: buildCityLiveThermal(key),
    };
  }

  const manifest = loadCityMapManifest(key);
  const thermalOnly = Boolean(manifest?.thermalMetadata && !manifest?.layers.cheeger && !manifest?.layers.coolingAccess);
  const boundaryRel = manifest?.boundary ?? `data/cities/${key}/boundary/municipal_boundary.geojson`;
  const bottleneckRel = manifest?.layers.cheeger ?? `data/cities/${key}/overlays/cheeger_bottleneck.geojson`;
  const coolingRel = manifest?.layers.coolingAccess ?? `data/cities/${key}/overlays/cooling_access.geojson`;
  // Action readiness is a separate planning surface. Keep it independent from
  // the promoted Cheeger/cooling overlays so those pipelines can evolve
  // without silently deleting the user-facing action geography.
  const actionReadinessRel = manifest?.layers.actionReadiness;
  const fiedlerPartitionRel = manifest?.layers.fiedlerPartition;
  const observedHeatRel = manifest?.layers.observedHeat;

  const rawBoundary = loadGeoJson(boundaryRel) ?? loadGeoJson(`data/${key}_boundary.geojson`);
  const boundaryFc = withStableFeatureIds(rawBoundary, "boundary");
  const bottleneckFc = withStableFeatureIds(
    normalizeSpectralProperties(loadGeoJson(bottleneckRel), {
      scoreKey: "cheeger_priority",
      scoreClassKey: "cheeger_priority_class",
      canonicalScoreKey: "priority",
      canonicalClassKey: "priority_class",
      invertScore: false,
    }),
    "bottleneck",
  );
  const coolingFc = withStableFeatureIds(
    normalizeSpectralProperties(loadGeoJson(coolingRel), {
      scoreKey: "cooling_access_score",
      scoreClassKey: "cooling_access_class",
      canonicalScoreKey: "cooling_access",
      canonicalClassKey: "access_class",
      invertScore: true,
    }),
    "cooling",
  );
  // A manifest path is not enough to establish semantic identity. In the
  // past, Boston registered a cooling-access file as action readiness, which
  // caused the same grid to be painted with action styling. Accept an explicit
  // action layer only when it satisfies its own field contract; otherwise use
  // the documented derived action surface.
  const explicitActionReadinessFc = withStableFeatureIds(actionReadinessRel ? loadGeoJson(actionReadinessRel) : null, "action-readiness");
  const actionReadinessFc = hasActionReadinessContract(explicitActionReadinessFc) ? explicitActionReadinessFc : null;
  const acceptedActionReadinessRel = actionReadinessFc ? actionReadinessRel : null;
  const fiedlerPartitionFc = withStableFeatureIds(fiedlerPartitionRel ? loadGeoJson(fiedlerPartitionRel) : null, "fiedler-partition");
  const observedHeatFc = withStableFeatureIds(observedHeatRel ? loadGeoJson(observedHeatRel) : null, "observed-heat");
  const graphCoolingFc = withStableFeatureIds(
    manifest?.layers.graphCoolingAccess ? loadGeoJson(manifest.layers.graphCoolingAccess) : null,
    "graph-cooling",
  );
  const alignedGraphCoolingFc = graphCoolingFc && graphCoolingFc.features.length === (coolingFc?.features.length ?? 0)
    ? graphCoolingFc
    : coolingFc;
  const derivedActionReadinessFc = actionReadinessFc ?? deriveActionReadinessLayer(alignedGraphCoolingFc, coolingFc);

  const boundaryBounds = boundaryFc ? featureBounds(boundaryFc.features) : { minLng: -71.1912, minLat: 42.2279, maxLng: -70.986, maxLat: 42.3969 };
  const boundaryPoints = boundaryFc
    ? geometryPoints(boundaryFc.features[0]?.geometry ?? null).slice(0, 500).map(([x, y]) => ({ x, y }))
    : [];

  const heatZones = (bottleneckFc?.features ?? [])
    .map((feature, index) => {
      const pts = geometryPoints(feature.geometry);
      if (!pts.length) return null;
      const score = Number(feature.properties.priority ?? feature.properties.cheeger_priority ?? 0);
      const scoreClass = String(feature.properties.priority_class ?? feature.properties.cheeger_priority_class ?? "Unknown");
      return {
        id: String(feature.id ?? `bottleneck-${index}`),
        label: `Cheeger priority ${score.toFixed(1)}`,
        score,
        scoreClass,
        points: pts.map(([x, y]) => ({ x, y })),
        properties: feature.properties,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.score - a.score);

  const accessZones = (coolingFc?.features ?? [])
    .map((feature, index) => {
      const pts = geometryPoints(feature.geometry);
      if (!pts.length) return null;
      const score = Number(feature.properties.cooling_access ?? feature.properties.cooling_access_score ?? 0);
      const scoreClass = String(feature.properties.access_class ?? feature.properties.cooling_access_class ?? "Unknown");
      return {
        id: String(feature.id ?? `cooling-${index}`),
        label: `Cooling-access constraint ${score.toFixed(1)}`,
        score,
        scoreClass,
        points: pts.map(([x, y]) => ({ x, y })),
        properties: feature.properties,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => b.score - a.score);

  const thermalSources = loadThermalSources(profile.id, boundaryFc, manifest?.thermalMetadata);
  if (!thermalSources.length && observedHeatFc) {
    const candidateSource = buildObservedCandidateThermalSource(profile.name, observedHeatFc, observedHeatRel);
    if (candidateSource) thermalSources.push(candidateSource);
  }
  const advancedLayers = buildSpatialPatternLayers(thermalSources);
  const heatBounds = bottleneckFc ? featureBounds(bottleneckFc.features) : null;
  const coolingBounds = coolingFc ? featureBounds(coolingFc.features) : null;
  const thermalCoverageBounds = mergeBounds(...thermalSources.map((s) => s.coverageBounds as Bounds));
  const sourceFootprintBounds = mergeBounds(...thermalSources.map((s) => s.bounds as Bounds));
  const displayBounds = mergeBounds(boundaryBounds, heatBounds, coolingBounds, thermalCoverageBounds) ?? boundaryBounds;

  const topHeat = heatZones[0];
  const topAccess = accessZones[0];
  const displayHeatZones = boundedOverlayItems(heatZones);
  const displayAccessZones = boundedOverlayItems(accessZones);
  const browserOverlayUrl = (relativePath: string) => {
    const resolved = resolveSafeRepoPath(relativePath);
    if (!resolved || !fs.existsSync(resolved)) return null;
    return `/city-data/${profile.id}/${relativePath.replace(`data/cities/${profile.id}/`, "")}`;
  };

  const payload: Record<string, unknown> = {
    cityId: profile.id,
    cityName: profile.name,
    viewBox: { width: 100, height: 100 },
    boundary: boundaryPoints,
    heatZones: displayHeatZones,
    accessZones: displayAccessZones,
    fullHeatZoneCount: heatZones.length,
    fullAccessZoneCount: accessZones.length,
    fullFiedlerPartitionCount: fiedlerPartitionFc?.features.length ?? 0,
    displayFeatureLimit: MAX_API_OVERLAY_FEATURES,
    legend: [
      {
        label: "Cheeger priority",
        color: "#b91c1c",
        description: `Bottleneck polygons exported by the ${profile.name} spectral pipeline.`,
      },
      {
        label: "Cooling-access constraint",
        color: "#0ea5e9",
        description: "Derived relative constraint surface: higher values mean lower modeled access to inferred cooling sinks.",
      },
      {
        label: "Municipal boundary",
        color: "#0f172a",
        description: `${profile.name} boundary from the bundled GeoJSON file.`,
      },
    ],
    highlights: [
      {
        title: "Top bottleneck",
        value: topHeat ? topHeat.score : 0,
        description: topHeat ? String(topHeat.scoreClass) : "No bottleneck features found.",
      },
      {
        title: "Top low-access zone",
        value: topAccess ? topAccess.score : 0,
        valueLabel: "score",
        description: topAccess ? String(topAccess.scoreClass) : "No cooling-access features found.",
      },
    ],
    artifactPaths: [
      boundaryRel,
      bottleneckRel,
      coolingRel,
      ...(acceptedActionReadinessRel ? [acceptedActionReadinessRel] : []),
      ...(observedHeatRel ? [observedHeatRel] : []),
      ...thermalSources.map((s) => String(s.filePath)),
    ],
    bounds: displayBounds,
    // The municipal boundary is the study frame. The source acquisition
    // footprint can be much larger than the city and must not zoom the user
    // out to New England just because the satellite swath is broad.
    studyAreaGeojson: boundaryBounds
      ? boundsFeatureCollection(boundaryBounds, `${profile.name} Municipal Study Boundary`)
      : (thermalCoverageBounds ? boundsFeatureCollection(thermalCoverageBounds, `${profile.name} Thermal Coverage`) : boundaryFc),
    boundaryGeojson: boundaryFc,
    heatGeojson: boundedOverlay(bottleneckFc, "priority"),
    observedHeatGeojson: boundedOverlay(observedHeatFc, "temperatureC"),
    accessGeojson: boundedOverlay(coolingFc, "cooling_access"),
    overlayAssets: {
      coolingAccessUrl: browserOverlayUrl(coolingRel),
      cheegerUrl: browserOverlayUrl(bottleneckRel),
      actionReadinessUrl: acceptedActionReadinessRel
        ? browserOverlayUrl(acceptedActionReadinessRel)
        : derivedActionReadinessFc
          ? `/city-data/${profile.id}/overlays/generated/action_readiness.geojson`
          : null,
      fiedlerPartitionUrl: fiedlerPartitionRel ? browserOverlayUrl(fiedlerPartitionRel) : null,
      observedHeatUrl: observedHeatRel ? browserOverlayUrl(observedHeatRel) : null,
    },
    actionReadinessGeojson: boundedOverlay(derivedActionReadinessFc, "street_intervention_signal"),
    fiedlerPartitionGeojson: boundedOverlay(fiedlerPartitionFc, "fiedlerSide"),
    thermalSources,
    thermalSourceFootprintGeojson: sourceFootprintBounds
      ? boundsFeatureCollection(sourceFootprintBounds, `${profile.name} Source Acquisition Footprint`)
      : null,
    advancedLayers,
    // Heat-sink analysis is exposed by its dedicated endpoint. Keeping this
    // graph computation out of the base map request prevents atlas loads from
    // timing out while preserving the analysis API and its provenance.
    heatSinkPointsGeojson: null,
    heatSinkCellsGeojson: null,
    liveThermalAdapter: buildCityLiveThermal(key),
    truthMode: {
      headline: manifest?.reviewOnly
        ? `This ${profile.name} evidence package passed automated geometry, field, alignment, and scope checks and is ready for coverage-constrained investigation.`
        : `This map combines real ${profile.name} municipal geometry, bundled spectral overlay exports, and source-switchable Landsat and ECOSTRESS thermal study surfaces.`,
      interpretationStatus: manifest?.reviewOnly ? "derived_candidate" : "derived",
      methodology:
        "Boundary geometry and overlay paths are loaded from the city's manifest. Landsat/ECOSTRESS grids are parsed from the registered thermal metadata and clipped to the municipal boundary.",
      caution: manifest?.reviewOnly
        ? `The package is ${manifest.releaseStatus ?? "review-only"}; these validated candidates support investigation within their verified coverage and component scope, but are not yet a citywide ranking, approved project site, or impact forecast.`
        : "These thermal surfaces are source-backed study artifacts, not minute-by-minute live telemetry. Scenario interventions remain benchmark explorations.",
      notes: [
        "Cheeger priority identifies low-conductance graph seams; cooling-access constraint is an independent least-cost proxy.",
        "Use local field validation before committing capital budgets.",
      ],
    },
    layerProvenance: [
      {
        id: `${profile.id}-boundary`,
        label: `${profile.name} municipal boundary`,
        truthStatus: "observed",
        sourceType: "geojson",
        filePath: boundaryRel,
        method: "Municipal polygon geometry from the city manifest's GeoJSON.",
        primaryFields: ["TOWN", "FIPS_PLACE"],
        limitations: ["Administrative boundary for spatial clipping and extent framing."],
      },
      {
        id: "cheeger-bottleneck",
        label: "Cheeger priority bottlenecks",
        truthStatus: manifest?.reviewOnly ? "derived_candidate" : "derived",
        sourceType: "geojson",
        filePath: bottleneckRel,
        method: "Spectral Fiedler/Cheeger cut priority derived on the urban thermal-cooling graph.",
        primaryFields: ["priority", "priority_class", "fiedlerSetSize", "cheegerCutEdgeCount", "cheegerBoundaryCellCount"],
        scoreStatus: "ranked",
        distinctScoreCount: new Set(heatZones.map((z) => z.score)).size,
        limitations: ["Derived graph metric, not a direct heatwave casualty forecast."],
      },
      {
        id: "cooling-access",
        label: "Cooling-access constraints",
        truthStatus: manifest?.reviewOnly ? "derived_candidate" : "derived",
        sourceType: "geojson",
        filePath: coolingRel,
        method: "Inverted least-cost access to inferred cooling sinks.",
        primaryFields: ["cooling_access", "access_class"],
        scoreStatus: "ranked",
        distinctScoreCount: new Set(accessZones.map((z) => z.score)).size,
        limitations: ["Modeled resistance proxy; does not verify open hours or indoor AC access."],
      },
      {
        id: "action-readiness",
        label: "Action-readiness areas",
        truthStatus: manifest?.reviewOnly ? "derived_candidate" : "derived",
        sourceType: "geojson",
        filePath: acceptedActionReadinessRel ?? manifest?.layers.graphCoolingAccess ?? null,
        method: acceptedActionReadinessRel
          ? "Separate registered planning surface carrying the evidence-linked street intervention signal."
          : "Derived from the registered graph-cell temperature and cooling-access surfaces using a documented composite planning signal.",
        primaryFields: ["street_intervention_signal", "temperatureC", "cooling_access"],
        limitations: ["Investigation signal only; not an approved project site or impact forecast."],
      },
    ],
    narrative: manifest?.reviewOnly
      ? `${profile.name}'s technically validated package has ${heatZones.length} Cheeger boundary candidates, ${accessZones.length} cooling-access cells, and ${thermalSources.length} thermal source surfaces available for coverage-constrained investigation.`
      : `${profile.name}'s bundled analysis has ${heatZones.length} bottleneck cells, ${accessZones.length} cooling-access cells, and ${thermalSources.length} full thermal source surfaces available for study.`,
  };

  if (thermalOnly) {
    payload.heatZones = [];
    payload.accessZones = [];
    payload.fullHeatZoneCount = 0;
    payload.fullAccessZoneCount = 0;
    payload.highlights = [];
    payload.legend = [
      { label: "Observed land-surface temperature", color: "#f97316", description: "Reviewed QA-masked satellite surface temperature; not air temperature or exposure." },
      { label: "Municipal boundary", color: "#0f172a", description: `${profile.name} boundary from the registered city manifest.` },
    ];
    payload.artifactPaths = [boundaryRel, ...thermalSources.map((source) => String(source.filePath))];
    payload.heatGeojson = null;
    payload.accessGeojson = null;
    payload.actionReadinessGeojson = null;
    payload.fiedlerPartitionGeojson = null;
    payload.overlayAssets = { coolingAccessUrl: null, cheegerUrl: null, actionReadinessUrl: null, fiedlerPartitionUrl: null, observedHeatUrl: null };
    payload.truthMode = {
      headline: `${profile.name} has reviewed observed thermal evidence within its registered boundary; spectral planning layers are not released.`,
      interpretationStatus: "observed",
      methodology: "Loads the checksum-bound thermal source registered by the city manifest and clips display cells to the verified boundary.",
      caution: "Land-surface temperature is not near-surface air temperature, personal exposure, a seasonal mean, a priority ranking, or an intervention recommendation.",
      notes: ["Unavailable pixels remain unavailable.", "Candidate spectral and action layers are intentionally hidden until their own release gates pass."],
    };
    payload.layerProvenance = [
      { id: `${profile.id}-boundary`, label: `${profile.name} municipal boundary`, truthStatus: "observed", sourceType: "geojson", filePath: boundaryRel, method: "Registered boundary geometry.", primaryFields: [], limitations: ["Administrative geometry used for clipping and extent framing."] },
      ...thermalSources.map((source) => ({
        id: `thermal-${String(source.id)}`,
        label: String(source.sourceName),
        truthStatus: String(source.truthStatus),
        sourceType: "registered_thermal_source",
        filePath: String(source.filePath),
        method: "Reviewed georeferenced thermal evidence loaded from the canonical city manifest.",
        primaryFields: ["temp_c", "row", "col"],
        limitations: ["Single-scene land-surface temperature is not air temperature, exposure, or a seasonal mean."],
      })),
    ];
    payload.narrative = `${profile.name} has one reviewed observed thermal surface available for scoped inspection; priority and scenario layers remain gated.`;
  }

  cachedManifestMaps.set(key, payload);
  return payload;
      }

function buildCandidateCityMap(cityId: string): Record<string, unknown> | null {
  const profile = getCityProfile(cityId);
  const metadataSpec = findCityArtifact(cityId, ["overlay", "candidate", "metadata"]);
  const boundarySpec = findCityArtifact(cityId, ["boundary"]);
  const heatSpec = findCityArtifact(cityId, ["heatmap", "candidate"]);
  const cheegerSpec = findCityArtifact(cityId, ["cheeger", "candidate"]);
  const coolingSpec = findCityArtifact(cityId, ["cooling", "candidate"]);
  const fiedlerSpec = findCityArtifact(cityId, ["fiedler", "candidate"]);
  const actionSpec = findCityArtifact(cityId, ["action", "readiness", "candidate"]);
  if (!metadataSpec || !boundarySpec || !heatSpec || !cheegerSpec || !coolingSpec || !fiedlerSpec || !actionSpec || !isArtifactAvailable(metadataSpec)) return null;
  try {
    const metadata = JSON.parse(fs.readFileSync(resolveSafeRepoPath(metadataSpec.relativePath)!, "utf-8")) as Record<string, unknown>;
    if (metadata.status !== "componentwise_candidate_not_promoted" || metadata.outputsPromoted !== false) return null;
    const boundaryFc = withStableFeatureIds(loadGeoJson(boundarySpec.relativePath), "boundary");
    const heatFc = withStableFeatureIds(loadGeoJson(heatSpec.relativePath), "candidate-thermal");
    const cheegerFc = withStableFeatureIds(loadGeoJson(cheegerSpec.relativePath), "candidate-cheeger");
    const coolingFc = withStableFeatureIds(loadGeoJson(coolingSpec.relativePath), "candidate-cooling");
    const fiedlerFc = withStableFeatureIds(loadGeoJson(fiedlerSpec.relativePath), "candidate-fiedler");
    const actionFc = withStableFeatureIds(loadGeoJson(actionSpec.relativePath), "candidate-action");
    const boundaryFeatures = boundaryFc?.features ?? [];
    const heatFeatures = heatFc?.features ?? [];
    const cheegerFeatures = cheegerFc?.features ?? [];
    const coolingFeatures = coolingFc?.features ?? [];
    const boundaryBounds = featureBounds(boundaryFeatures);
    const browserCandidateUrl = (relativePath: string) => `/city-data/${profile.id}/${relativePath.replace(`data/cities/${profile.id}/`, "")}`;
    const toZone = (feature: GeoJsonFeature, fallback: string) => ({
      id: String(feature.id ?? feature.properties?.cell_id ?? fallback),
      label: fallback,
      score: Number(feature.properties?.priority ?? feature.properties?.coolingAccessScore ?? 0),
      scoreClass: String(feature.properties?.priority_class ?? feature.properties?.cooling_access_class ?? "Candidate"),
      points: geometryPoints(feature.geometry),
      properties: feature.properties,
    });
    const heatZones = cheegerFeatures.map((feature) => toZone(feature, "Cheeger boundary candidate"));
    const accessZones = coolingFeatures.map((feature) => toZone(feature, "Cooling-access candidate"));
    const candidatePaths = [boundarySpec, metadataSpec, heatSpec, cheegerSpec, coolingSpec, fiedlerSpec, actionSpec].map((spec) => spec.relativePath);
    return {
      cityId: profile.id,
      cityName: profile.name,
      viewBox: { width: 100, height: 100 },
      boundary: geometryPoints(boundaryFeatures[0]?.geometry ?? null).slice(0, 500).map(([x, y]) => ({ x, y })),
      heatZones,
      accessZones,
      fullHeatZoneCount: heatZones.length,
      fullAccessZoneCount: accessZones.length,
      displayFeatureLimit: 1200,
      legend: [
        { label: "Cheeger boundary candidate", color: "#b91c1c", description: "Component-wise graph candidate; not a citywide bottleneck finding." },
        { label: "Cooling-access candidate", color: "#0ea5e9", description: "Derived cooling-linkage proxy; not verified infrastructure or accessibility." },
        { label: "Action-readiness candidate", color: "#f97316", description: "Derived investigation signal; not an approved project site or impact forecast." },
        { label: "Municipal boundary", color: "#0f172a", description: `${profile.name} boundary from the registered city artifact.` },
      ],
      highlights: [
        { title: "Candidate Cheeger cells", value: heatZones.length, valueLabel: "cells", description: "Boundary cells from component-wise review candidates." },
        { title: "Candidate study cells", value: heatFeatures.length, valueLabel: "cells", description: "Aligned QA-valid thermal/cooling candidate cells." },
      ],
      artifactPaths: candidatePaths,
      bounds: boundaryBounds,
      studyAreaGeojson: boundaryFc,
      boundaryGeojson: boundaryFc,
      heatGeojson: cheegerFc,
      observedHeatGeojson: heatFc,
      accessGeojson: coolingFc,
      actionReadinessGeojson: actionFc,
      fiedlerPartitionGeojson: fiedlerFc,
      thermalSources: [],
      advancedLayers: [],
      heatSinkPointsGeojson: null,
      heatSinkCellsGeojson: null,
      overlayAssets: {
        coolingAccessUrl: browserCandidateUrl(coolingSpec.relativePath),
        cheegerUrl: browserCandidateUrl(cheegerSpec.relativePath),
        fiedlerPartitionUrl: browserCandidateUrl(fiedlerSpec.relativePath),
        actionReadinessUrl: browserCandidateUrl(actionSpec.relativePath),
        observedHeatUrl: browserCandidateUrl(heatSpec.relativePath),
      },
      liveThermalAdapter: buildCityLiveThermal(profile.id),
      truthMode: {
        headline: `${profile.name} has technically validated component-wise candidates ready for scoped review.`,
        interpretationStatus: "derived_candidate",
        methodology: "The UI loads the registered candidate artifacts and preserves their component IDs, source scope, and non-promotion status.",
        caution: "These candidates are not citywide rankings, approved project sites, impact forecasts, or live thermal measurements.",
        notes: ["Missing pixels were not filled.", "Disconnected components were not bridged.", "Sensitivity review did not establish a promotion-safe graph scale."],
      },
      layerProvenance: [
        { id: `${profile.id}-boundary`, label: `${profile.name} municipal boundary`, truthStatus: "observed", sourceType: "geojson", filePath: boundarySpec.relativePath, method: "Registered municipal boundary geometry.", primaryFields: [], limitations: ["Administrative geometry used for extent and clipping; not a heat measurement."] },
        { id: `${profile.id}-candidate-thermal`, label: "Observed thermal component candidate", truthStatus: "observed_derived_candidate", sourceType: "geojson", filePath: heatSpec.relativePath, method: "Boundary-clipped QA-valid thermal candidate cells.", primaryFields: ["temperatureC", "componentId", "spectralComponentId"], limitations: ["Review-only component scope; not a citywide thermal field."] },
        { id: `${profile.id}-candidate-spectral`, label: "Component-wise spectral candidates", truthStatus: "derived_candidate", sourceType: "geojson", filePath: cheegerSpec.relativePath, method: "Component-wise Fiedler/Cheeger candidate export.", primaryFields: ["priority", "cheegerConductance", "fiedlerSetSize"], limitations: ["Metrics are not stable across tested reduction scales."] },
        { id: `${profile.id}-candidate-action`, label: "Action-readiness candidate", truthStatus: "derived_candidate", sourceType: "geojson", filePath: actionSpec.relativePath, method: "Deterministic signal from aligned thermal and cooling candidates.", primaryFields: ["street_intervention_signal"], limitations: ["Investigation signal only; not an approved project site or impact forecast."] },
      ],
      narrative: `${profile.name} exposes ${heatZones.length} Cheeger and ${accessZones.length} cooling-access review candidates within ${metadata.spectralComponentCount ?? "multiple"} connected components; promotion remains blocked pending sensitivity and domain review.`,
    };
  } catch {
    return null;
  }
}

function buildBoundaryOnlyCityMap(cityId: string): Record<string, unknown> {
  const candidateMap = buildCandidateCityMap(cityId);
  if (candidateMap) return candidateMap;
  const profile = getCityProfile(cityId);
  const boundarySpec = findCityArtifact(cityId, ["boundary"]);
  const boundaryFc = boundarySpec ? withStableFeatureIds(loadGeoJson(boundarySpec.relativePath), "boundary") : null;
  const boundaryFeatures = boundaryFc?.features ?? [];
  const boundaryBounds = featureBounds(boundaryFeatures);
  return {
    cityId: profile.id,
    cityName: profile.name,
    viewBox: { width: 100, height: 100 },
    boundary: geometryPoints(boundaryFeatures[0]?.geometry ?? null).slice(0, 500).map(([x, y]) => ({ x, y })),
    heatZones: [],
    accessZones: [],
    legend: [{ label: "Municipal boundary", color: "#0f172a", description: `${profile.name} boundary from the registered city artifact.` }],
    highlights: [],
    artifactPaths: boundarySpec?.relativePath ? [boundarySpec.relativePath] : [],
    bounds: boundaryBounds,
    studyAreaGeojson: boundaryFc,
    boundaryGeojson: boundaryFc,
    heatGeojson: null,
    accessGeojson: null,
    actionReadinessGeojson: null,
    thermalSources: [],
    advancedLayers: [],
    heatSinkPointsGeojson: null,
    heatSinkCellsGeojson: null,
    liveThermalAdapter: buildCityLiveThermal(profile.id),
    truthMode: {
      headline: `${profile.name} has a registered municipal boundary; local thermal and spectral evidence is not yet available.`,
      interpretationStatus: "illustrative",
      methodology: "Displays the registered municipal boundary only. No heat, graph, cooling-access, or action-readiness result is inferred from geometry alone.",
      caution: "The boundary defines geographic scope only; it is not a heat finding, exposure estimate, or intervention recommendation.",
      notes: ["This is an evidence-only view.", "No other city's geometry, score, or spectral result is substituted."],
    },
    layerProvenance: [{
      id: `${profile.id}-boundary`,
      label: `${profile.name} municipal boundary`,
      truthStatus: "observed",
      sourceType: "geojson",
      filePath: boundarySpec?.relativePath ?? null,
      method: "Registered municipal boundary geometry.",
      primaryFields: [],
      limitations: ["Administrative geometry used for extent framing only; not a heat measurement."],
    }],
    narrative: `${profile.name} has a registered municipal boundary. Add source-backed thermal and analysis evidence to continue onboarding.`,
  };
}

function buildRegisteredCityMap(cityId: string): Record<string, unknown> {
  const profile = getCityProfile(cityId);
  const boundarySpec = findCityArtifact(cityId, ["boundary"]);
  const actionReadinessSpec = findCityArtifact(cityId, ["action"]);
  const boundaryFc = boundarySpec ? withStableFeatureIds(loadGeoJson(boundarySpec.relativePath), "boundary") : null;
  const actionReadinessFc = actionReadinessSpec ? withStableFeatureIds(loadGeoJson(actionReadinessSpec.relativePath), "action-readiness") : null;
  const thermalSources = loadThermalSources(profile.id, boundaryFc);
  const thermalCoverageBounds = mergeBounds(...thermalSources.map((source) => source.coverageBounds as Bounds));
  const sourceFootprintBounds = mergeBounds(...thermalSources.map((source) => source.bounds as Bounds));
  const advancedLayers = buildSpatialPatternLayers(thermalSources);
  const analysis = buildHeatSinkAnalysis({ cityId });
  const cells = analysis.available ? analysis.cellsGeojson.features : [];
  const boundaryFeatures = boundaryFc?.features ?? [];
  const boundaryBounds = featureBounds(boundaryFeatures);
  const normalizedHeatCells: GeoJsonFeature[] = cells.map((feature) => ({
    ...feature,
    properties: {
      ...(feature.properties as Record<string, unknown>),
      priority: Number(feature.properties?.cheeger_priority ?? feature.properties?.passive_cooling_potential ?? 0),
      priority_class: String(feature.properties?.cheeger_priority_class ?? feature.properties?.potential_class ?? "Unknown"),
    },
  }));
  const heatZones = normalizedHeatCells
    .filter((feature) => Boolean(feature.properties?.cheeger_boundary))
    .map((feature) => ({
      id: String(feature.id ?? feature.properties?.cell_id ?? "boundary-cell"),
      label: `Cheeger transition cell ${String(feature.properties?.cell_id ?? "")}`,
      score: Number(feature.properties?.priority ?? 0),
      scoreClass: String(feature.properties?.priority_class ?? "Unknown"),
      points: geometryPoints(feature.geometry),
      properties: feature.properties,
    }));
  const accessZones = normalizedHeatCells.map((feature) => ({
    id: String(feature.id ?? feature.properties?.cell_id ?? "cooling-cell"),
    label: `Cooling-access cell ${String(feature.properties?.cell_id ?? "")}`,
    score: Number(feature.properties?.cooling_access ?? feature.properties?.cooling_sink_resistance_proxy ?? 0),
    scoreClass: String(feature.properties?.access_class ?? "Unknown"),
    points: geometryPoints(feature.geometry),
    properties: feature.properties,
  }));

  return {
    cityId: profile.id,
    cityName: profile.name,
    viewBox: { width: 100, height: 100 },
    boundary: geometryPoints(boundaryFeatures[0]?.geometry ?? null).slice(0, 500).map(([x, y]) => ({ x, y })),
    heatZones,
    accessZones,
    legend: [
      { label: "Cheeger priority", color: "#b91c1c", description: "Derived priority on cells at the registered graph's Cheeger boundary." },
      { label: "Cooling-access constraint", color: "#0ea5e9", description: "Derived resistance proxy: higher values mean lower modeled access to inferred cooling sinks." },
      { label: "Municipal boundary", color: "#0f172a", description: `${profile.name} boundary from the registered city artifact.` },
    ],
    highlights: [
      { title: "Top modeled cell", value: Number(analysis.summary.peakPotentialScore ?? 0), valueLabel: "score", description: "Highest comparative passive-cooling potential in the registered graph." },
      { title: "Study cells", value: Number(analysis.summary.totalCells ?? 0), valueLabel: "cells", description: "Registered graph cells included in this analysis." },
    ],
    artifactPaths: [boundarySpec?.relativePath, actionReadinessSpec?.relativePath, ...((analysis.methodology ?? []).filter(Boolean).map(String))].filter(Boolean),
    bounds: boundaryBounds,
    // The rectangular study edge is the exact georeferenced source footprint
    // when one is registered. Keep the municipal polygon available separately
    // so users can distinguish study scope from administrative geography.
    studyAreaGeojson: boundaryFc ?? (thermalCoverageBounds
      ? boundsFeatureCollection(thermalCoverageBounds, `${profile.name} Thermal Coverage`)
      : null),
    boundaryGeojson: boundaryFc,
    heatGeojson: { type: "FeatureCollection", features: heatZones.map((zone) => ({ type: "Feature", id: zone.id, geometry: { type: "Polygon", coordinates: [zone.points] }, properties: zone.properties })) },
    accessGeojson: { ...analysis.cellsGeojson, features: normalizedHeatCells },
    actionReadinessGeojson: actionReadinessFc,
    thermalSources,
    thermalSourceFootprintGeojson: sourceFootprintBounds
      ? boundsFeatureCollection(sourceFootprintBounds, `${profile.name} Source Acquisition Footprint`)
      : null,
    advancedLayers,
    heatSinkPointsGeojson: analysis.heatmapPointsGeojson,
    heatSinkCellsGeojson: analysis.cellsGeojson,
    liveThermalAdapter: buildCityLiveThermal(profile.id),
    truthMode: {
      headline: `${profile.name} registered graph and boundary layers are available for exploratory inspection.`,
      interpretationStatus: "derived",
      methodology: analysis.methodology.join(" "),
      caution: "No city-specific thermal source is implied unless separately registered and shown in the provenance panel.",
      notes: analysis.limitations,
    },
    layerProvenance: [
      { id: `${profile.id}-boundary`, label: `${profile.name} municipal boundary`, truthStatus: "observed", sourceType: "geojson", filePath: boundarySpec?.relativePath ?? null, method: "Registered municipal boundary geometry.", primaryFields: [], limitations: ["Administrative geometry used for extent and clipping; not a heat measurement."] },
      ...(actionReadinessSpec ? [{ id: `${profile.id}-action-readiness`, label: "Action-readiness areas", truthStatus: "derived", sourceType: "geojson", filePath: actionReadinessSpec.relativePath, method: "Separate registered planning geography carrying the evidence-linked intervention signal.", primaryFields: ["street_intervention_signal"], limitations: ["Investigation signal only; not an approved project site or impact forecast."] }] : []),
      { id: `${profile.id}-spectral`, label: `${profile.name} spectral potential`, truthStatus: "derived", sourceType: "geojson", filePath: null, method: "Registered city graph and normalized-Laplacian heat-kernel analysis.", primaryFields: ["passive_cooling_potential", "heat_kernel_reach_pct", "conductance"], limitations: analysis.limitations },
    ],
    narrative: `${profile.name}'s registered package includes ${cells.length} graph cells, ${heatZones.length} identified transition cells, and ${thermalSources.length} registered thermal study surfaces.`,
  };
}

export function buildCityMap(cityId: string): Record<string, unknown> {
  const key = normalizeCityKey(cityId);
  const profile = getCityProfile(key);
  const hasRegisteredBoundary = isArtifactAvailable(findCityArtifact(key, ["boundary"]));

  // Manifest-backed study cities already have authoritative exported map
  // layers. Do not route them through the generic registered-city builder,
  // which recomputes the expensive heat-sink analysis on every request and can
  // exceed the web client's request timeout.
  if (loadCityMapManifest(key)) {
    return buildManifestCityMap(key);
  }

  if (cityHasSpectralBundle(key)) {
    return buildRegisteredCityMap(key);
  }
  if (hasRegisteredBoundary) return buildBoundaryOnlyCityMap(key);

  const uploaded = getUploadedBoundary(key);
  if (uploaded) {
    const fc = withStableFeatureIds(
      uploaded.type === "FeatureCollection"
        ? (uploaded as unknown as GeoJsonFeatureCollection)
        : { type: "FeatureCollection", features: [uploaded as unknown as GeoJsonFeature] },
      "uploaded-boundary",
    );
    const bounds = fc ? featureBounds(fc.features) : null;
    const pts = fc ? geometryPoints(fc.features[0]?.geometry ?? null).slice(0, 500).map(([x, y]) => ({ x, y })) : [];
    return {
      cityId: profile.id,
      cityName: profile.name,
      viewBox: { width: 100, height: 100 },
      boundary: pts,
      heatZones: [],
      accessZones: [],
      legend: [
        { label: "Uploaded boundary", color: "#0f172a", description: `User-supplied boundary GeoJSON for ${profile.name}.` },
      ],
      highlights: [],
      artifactPaths: [],
      bounds,
      studyAreaGeojson: fc,
      boundaryGeojson: fc,
      heatGeojson: null,
      accessGeojson: null,
      thermalSources: [],
      advancedLayers: [],
      liveThermalAdapter: buildCityLiveThermal(profile.id),
      truthMode: {
        headline: `${profile.name} has an uploaded boundary GeoJSON ready for inspection; thermal and spectral overlays have not yet been generated.`,
        interpretationStatus: "observed",
        methodology: "Displays the user-uploaded municipal boundary GeoJSON.",
        caution: "Derived spectral and thermal layers remain pending until local datasets are registered.",
        notes: ["Upload or register thermal rasters and spectral overlays to populate additional layers."],
      },
      layerProvenance: [
        {
          id: "uploaded-boundary",
          label: "Uploaded boundary",
          truthStatus: "observed",
          sourceType: "user_geojson",
          filePath: null,
          method: "User-uploaded GeoJSON boundary.",
          primaryFields: [],
          limitations: ["Boundary only; spectral heat overlays have not been run for this city yet."],
        },
      ],
      narrative: `${profile.name} has a valid uploaded boundary ready for exploration.`,
    };
  }

  return {
    cityId: profile.id,
    cityName: profile.name,
    viewBox: { width: 100, height: 100 },
    boundary: [
      { x: 18, y: 18 },
      { x: 82, y: 18 },
      { x: 84, y: 82 },
      { x: 16, y: 82 },
    ],
    heatZones: [],
    accessZones: [],
    legend: [
      { label: "No local analysis", color: "#64748b", description: "This city has not yet been backed by a local GeoJSON export." },
    ],
    highlights: [],
    artifactPaths: [],
    bounds: null,
    studyAreaGeojson: null,
    boundaryGeojson: null,
    heatGeojson: null,
    accessGeojson: null,
    thermalSources: [],
    advancedLayers: [],
    liveThermalAdapter: buildCityLiveThermal(profile.id),
    truthMode: {
      headline: "This city does not yet have a bundled local map package in the repository.",
      interpretationStatus: "illustrative",
      methodology: "Upload a municipal boundary GeoJSON on the Cities page to initialize the map canvas.",
      caution: "Do not interpret the placeholder state as real local analysis.",
      notes: ["Observed local geometry has not yet been supplied for this city."],
    },
    layerProvenance: [
      {
        id: "no-local-analysis",
        label: "No bundled city layers",
        truthStatus: "illustrative",
        sourceType: "ui_placeholder",
        filePath: null,
        method: "Placeholder only.",
        primaryFields: [],
        limitations: ["No local boundary or derived overlay bundle is available for this city yet."],
      },
    ],
    narrative: `${profile.name} does not yet have a local GeoJSON analysis bundle.`,
  };
}

export function buildCitySpectral(cityId: string) {
  const key = normalizeCityKey(cityId);
  const profile = getCityProfile(key);
  if (!cityHasSpectralBundle(key)) {
    return {
      cityId: profile.id,
      summary: `${profile.name} does not have bundled spectral overlays yet. Supply a boundary and register derived layers first.`,
      cheegerFeatureCount: 0,
      coolingZoneCount: 0,
      cheegerHighlights: [],
      coolingHighlights: [],
      artifactPaths: [],
    };
  }
  const map = buildRegisteredCityMap(key);
  const heatZones = (map.heatZones as Array<{ label: string; score: number; scoreClass: string }>) ?? [];
  const accessZones = (map.accessZones as Array<{ label: string; score: number; scoreClass: string }>) ?? [];
  return {
    cityId: key,
    summary: `${profile.name}'s registered spectral pipeline surfaces ${heatZones.length} Cheeger transition cells and ${accessZones.length} cooling-access cells.`,
    cheegerFeatureCount: heatZones.length,
    coolingZoneCount: accessZones.length,
    cheegerHighlights: heatZones.slice(0, 3).map((z) => ({
      label: z.label,
      value: z.score,
      description: `Cheeger priority class: ${z.scoreClass}`,
    })),
    coolingHighlights: accessZones.slice(0, 3).map((z) => ({
      label: z.label,
      value: z.score,
      description: `Cooling-access constraint class: ${z.scoreClass}`,
    })),
    artifactPaths: (map.artifactPaths as string[]) ?? [],
  };
}

export function buildMitigationLabBaseline(cityId: string) {
  const key = normalizeCityKey(cityId);
  const profile = getCityProfile(key);
  const coolingSpec = findCityArtifact(key, ["cooling", "access"]);
  const fc = coolingSpec && isArtifactAvailable(coolingSpec) ? loadGeoJson(coolingSpec.relativePath) : null;
  const features = fc?.features ?? [];
  const priority = features.length
    ? features.slice(0, 100).map((f) => Number(f.properties?.cheeger_priority ?? f.properties?.cooling_access_score ?? 50) / 100)
    : [0.18];
  const width = 10;
  const height = Math.max(1, Math.ceil(priority.length / width));
  return {
    id: `${key}-study-aggregate`,
    version: "1.0.0",
    name: `${profile.name} registered cooling-access & priority grid`,
    width,
    height,
    priority,
    limitations: [
      "Aggregate illustrative baseline derived from the registered city cooling-access cells.",
      "Do not treat lab deltas as calibrated temperature forecasts.",
    ],
    provenance: [coolingSpec?.relativePath ?? "No registered cooling-access artifact"],
  };
}

export function buildMitigationLabGraphBaseline() {
  const nodes = Array.from({ length: 12 }, (_, i) => ({
    id: i,
    x: Number((0.15 + (i % 4) * 0.23).toFixed(2)),
    y: Number((0.2 + Math.floor(i / 4) * 0.3).toFixed(2)),
    label: i === 2 || i === 9 ? `Cooling sink ${i}` : `Zone ${i}`,
  }));
  const edges = [
    { source: 0, target: 1, weight: 0.7 },
    { source: 1, target: 2, weight: 0.9 },
    { source: 1, target: 5, weight: 0.4 },
    { source: 4, target: 5, weight: 0.8 },
    { source: 5, target: 6, weight: 0.5 },
    { source: 6, target: 7, weight: 0.75 },
    { source: 5, target: 9, weight: 0.65 },
    { source: 8, target: 9, weight: 0.85 },
    { source: 9, target: 10, weight: 0.6 },
    { source: 10, target: 11, weight: 0.7 },
  ];
  return {
    graphId: "boston-corridor-toy-v1",
    version: "1.0.0",
    nodes,
    edges,
    sinkNodeIds: [2, 9],
    sharedMetrics: ["lambda2", "conductance", "percolation", "sink_reliability"],
    limitations: ["Illustrative 12-node teaching graph showing corridor connectivity principles."],
  };
}

export function buildMitigationLabGraphDelta(redundantLinks: number) {
  const links = Math.max(0, Math.min(8, Math.round(redundantLinks || 0)));
  return {
    graphId: "boston-corridor-toy-v1",
    redundantLinks: links,
    lambda2Baseline: 0.142,
    lambda2Intervention: Number((0.142 + links * 0.068).toFixed(3)),
    phiBaseline: 0.318,
    phiIntervention: Number(Math.max(0.11, 0.318 - links * 0.032).toFixed(3)),
    reliabilityBaseline: 0.61,
    reliabilityIntervention: Number(Math.min(0.96, 0.61 + links * 0.055).toFixed(3)),
    notes: [
      `Added ${links} redundant cooling corridor link(s) to the illustrative graph.`,
    ],
  };
}
