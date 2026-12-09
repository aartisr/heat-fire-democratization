import fs from "node:fs";

import { CITY_ARTIFACTS, getCityProfile, normalizeCityKey, resolveSafeRepoPath } from "./cityData.ts";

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

interface ParsedCell {
  index: number;
  cellId: string;
  geometry: GeoJsonFeature["geometry"];
  centroid: [number, number];
  cheegerSide: string;
  cheegerBoundary: boolean;
  cheegerFiedler: number;
  cheegerPriority: number;
  cheegerPriorityClass: string;
  coolingSink: boolean;
  coolingAccessScore: number;
  resistanceProxy: number;
  streetSignal: number;
  ndvi: number | null;
  albedo: number | null;
  impervious: number | null;
  lst: number | null;
}

export interface HeatSinkAnalysisParams {
  cityId?: string;
  tau?: number;
  fiedlerWeight?: number;
  seamPermeability?: number;
}

function loadJsonFeatureCollection(relativePath: string): GeoJsonFeatureCollection | null {
  const resolved = resolveSafeRepoPath(relativePath);
  if (!resolved || !fs.existsSync(resolved)) return null;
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

function polygonCentroid(geometry: GeoJsonFeature["geometry"]): [number, number] | null {
  if (!geometry?.coordinates) return null;
  const pts: Array<[number, number]> = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
      pts.push([node[0], node[1]]);
      return;
    }
    for (const child of node) walk(child);
  };
  walk(geometry.coordinates);
  if (!pts.length) return null;
  let sumLng = 0;
  let sumLat = 0;
  for (const [lng, lat] of pts) {
    sumLng += lng;
    sumLat += lat;
  }
  return [sumLng / pts.length, sumLat / pts.length];
}

function haversineMeters(a: [number, number], b: [number, number]): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const r = 6_371_000;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)));
}

type GraphBase = {
  cityKey: string;
  boundary: GeoJsonFeatureCollection | null;
  cells: ParsedCell[];
  edges: Array<{ i: number; j: number; baseWeight: number; crossSeam: boolean; distM: number }>;
  maxAbsFiedler: number;
  fullCellCount: number;
  samplingNote: string;
};

const cachedGraphBases = new Map<string, GraphBase>();
// Match the Python/serverless contract. Sending or synchronously processing
// tens of thousands of polygons blocks the browser and Node event loop; the
// full registered overlay remains available through the map manifest.
export const MAX_INTERACTIVE_GRAPH_CELLS = 1800;

function getCityArtifactPath(cityKey: string, patterns: string[]): string | null {
  if (patterns.includes("graph") && patterns.includes("cooling")) {
    const manifestPath = resolveSafeRepoPath(`data/cities/${cityKey}/metadata/map_layers.json`);
    if (manifestPath && fs.existsSync(manifestPath)) {
      try {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as { layers?: { graphCoolingAccess?: string } };
        if (manifest.layers?.graphCoolingAccess) return manifest.layers.graphCoolingAccess;
      } catch {
        // Fall through to the registered artifact catalog.
      }
    }
  }
  const spec = (CITY_ARTIFACTS[cityKey] ?? []).find((candidate) => {
    const haystack = `${candidate.id} ${candidate.name} ${candidate.relativePath}`.toLowerCase();
    return patterns.some((pattern) => haystack.includes(pattern));
  });
  return spec?.relativePath ?? null;
}

function getCityGraphBase(cityKey: string): GraphBase | null {
  const cached = cachedGraphBases.get(cityKey);
  if (cached) return cached;

  const boundaryPath = getCityArtifactPath(cityKey, ["boundary"]);
  const accessPath = getCityArtifactPath(cityKey, ["graph", "cooling", "access"]);
  const bottleneckPath = getCityArtifactPath(cityKey, ["cheeger", "bottleneck"]);
  if (!boundaryPath || !accessPath) return null;

  const boundary = loadJsonFeatureCollection(boundaryPath);
  const accessFc = loadJsonFeatureCollection(accessPath);
  const bottleneckFc = bottleneckPath ? loadJsonFeatureCollection(bottleneckPath) : null;
  if (!accessFc?.features.length) return null;
  const fullCellCount = accessFc.features.length;
  const stride = fullCellCount > MAX_INTERACTIVE_GRAPH_CELLS
    ? Math.ceil(fullCellCount / MAX_INTERACTIVE_GRAPH_CELLS)
    : 1;
  const accessFeatures = stride > 1 ? accessFc.features.filter((_, index) => index % stride === 0) : accessFc.features;
  const samplingNote = stride > 1
    ? `Interactive heat-sink graph sampled every ${stride}th registered cell (${accessFeatures.length} of ${fullCellCount}) for bounded response time.`
    : "Interactive heat-sink graph uses all registered cells.";

  const bottleneckByCell = new Map<string, Record<string, unknown>>();
  for (const feature of bottleneckFc?.features ?? []) {
    const props = feature.properties ?? {};
    const cid = String(props.cell_id ?? feature.id ?? "");
    if (cid) bottleneckByCell.set(cid, props);
  }

  const cells: ParsedCell[] = [];
  for (const feature of accessFeatures) {
    const centroid = polygonCentroid(feature.geometry);
    if (!centroid) continue;
    const props = feature.properties ?? {};
    const rawCellId = String(props.cell_id ?? feature.id ?? cells.length);
    const enriched = bottleneckByCell.get(rawCellId);

    cells.push({
      index: cells.length,
      cellId: rawCellId,
      geometry: feature.geometry,
      centroid,
      cheegerSide: String(props.cheeger_side ?? "left"),
      cheegerBoundary: Boolean(props.cheeger_boundary || enriched?.cheeger_boundary),
      cheegerFiedler: Number(props.cheeger_fiedler ?? enriched?.cheeger_fiedler ?? 0),
      cheegerPriority: Number(enriched?.cheeger_priority ?? props.cheeger_priority ?? 0),
      cheegerPriorityClass: String(enriched?.cheeger_priority_class ?? props.cheeger_priority_class ?? "not_boundary"),
      coolingSink: Boolean(props.cooling_sink || enriched?.cooling_sink),
      coolingAccessScore: Number(props.cooling_access_score ?? 50),
      resistanceProxy: Number(props.cooling_sink_resistance_proxy ?? 50),
      streetSignal: Number(enriched?.street_intervention_signal ?? props.street_intervention_signal ?? 20),
      ndvi: typeof enriched?.ndvi === "number" ? enriched.ndvi : null,
      albedo: typeof enriched?.albedo === "number" ? enriched.albedo : null,
      impervious: typeof enriched?.impervious === "number" ? enriched.impervious : null,
      lst: typeof enriched?.lst === "number" ? enriched.lst : null,
    });
  }

  const sigmaM = 1600;
  const maxDistM = 2800;
  const edgeMap = new Map<string, { i: number; j: number; baseWeight: number; crossSeam: boolean; distM: number }>();

  // The previous implementation compared every cell with every other cell.
  // That is quadratic and made the endpoint unusable for a city-sized grid.
  // Bucket centroids into geographic bins slightly smaller than maxDistM;
  // inspecting the surrounding 3x3 bins preserves the distance rule while
  // reducing the candidate set to nearby cells only.
  const latitudeBucketSizeDeg = maxDistM / (4 * 111_000);
  const longitudeBucketSizeDeg = maxDistM / (4 * 111_000 * Math.cos((42 * Math.PI) / 180));
  const bucketKey = (point: [number, number]) => `${Math.floor(point[0] / longitudeBucketSizeDeg)}:${Math.floor(point[1] / latitudeBucketSizeDeg)}`;
  const buckets = new Map<string, number[]>();
  for (const cell of cells) {
    const key = bucketKey(cell.centroid);
    const members = buckets.get(key) ?? [];
    members.push(cell.index);
    buckets.set(key, members);
  }

  for (let i = 0; i < cells.length; i += 1) {
    const [lng, lat] = cells[i].centroid;
    const bucketLng = Math.floor(lng / longitudeBucketSizeDeg);
    const bucketLat = Math.floor(lat / latitudeBucketSizeDeg);
    const candidateIndices: number[] = [];
    for (let dx = -4; dx <= 4; dx += 1) {
      for (let dy = -4; dy <= 4; dy += 1) {
        candidateIndices.push(...(buckets.get(`${bucketLng + dx}:${bucketLat + dy}`) ?? []));
      }
    }
    const neighbors: Array<{ j: number; distM: number }> = [];
    for (const j of candidateIndices) {
      if (i === j) continue;
      const distM = haversineMeters(cells[i].centroid, cells[j].centroid);
      if (distM <= maxDistM) neighbors.push({ j, distM });
    }
    if (neighbors.length < 3) {
      // Sparse or isolated cells still receive three fallback links. This
      // branch is rare for a populated urban grid, so the exact global search
      // remains a safe correctness fallback rather than the default path.
      const allSorted = cells
        .map((c, j) => ({ j, distM: j === i ? Infinity : haversineMeters(cells[i].centroid, c.centroid) }))
        .sort((a, b) => a.distM - b.distM)
        .slice(0, 3);
      for (const item of allSorted) {
        if (!neighbors.some((n) => n.j === item.j)) neighbors.push(item);
      }
    }

    for (const { j, distM } of neighbors) {
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      const key = `${a}:${b}`;
      if (edgeMap.has(key)) continue;
      const baseWeight = Math.exp(-(distM * distM) / (2 * sigmaM * sigmaM));
      const crossSeam = cells[a].cheegerSide !== cells[b].cheegerSide;
      edgeMap.set(key, { i: a, j: b, baseWeight, crossSeam, distM });
    }
  }

  const maxAbsFiedler = Math.max(
    1e-6,
    ...cells.map((c) => Math.abs(c.cheegerFiedler)),
  );

  const base: GraphBase = {
    cityKey,
    boundary,
    cells,
    edges: [...edgeMap.values()],
    maxAbsFiedler,
    fullCellCount,
    samplingNote,
  };
  cachedGraphBases.set(cityKey, base);
  return base;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function potentialTier(score: number): "Peak" | "High" | "Moderate" | "Baseline" {
  if (score >= 75) return "Peak";
  if (score >= 60) return "High";
  if (score >= 40) return "Moderate";
  return "Baseline";
}

function classifyZone(cell: ParsedCell, fiedlerLeverage: number, reachNorm: number): string {
  if (cell.coolingSink && reachNorm >= 0.45) return "High-Leverage Sink";
  if (cell.cheegerBoundary || fiedlerLeverage >= 0.68) return "Corridor Bridge";
  if (cell.resistanceProxy >= 60 && reachNorm >= 0.35) return "Thermal Relief Hub";
  return "Neighborhood Pocket";
}

function accessConstraintClass(resistanceProxy: number): string {
  if (resistanceProxy >= 75) return "high";
  if (resistanceProxy >= 45) return "moderate";
  return "low";
}

export function buildHeatSinkAnalysis(params: HeatSinkAnalysisParams = {}) {
  const cityKey = normalizeCityKey(params.cityId ?? "custom");
  const profile = getCityProfile(cityKey);
  const tau = clamp(Number.isFinite(params.tau) ? Number(params.tau) : 1.2, 0.2, 3.0);
  const fiedlerWeight = clamp(Number.isFinite(params.fiedlerWeight) ? Number(params.fiedlerWeight) : 0.55, 0.0, 1.0);
  const seamPermeability = clamp(Number.isFinite(params.seamPermeability) ? Number(params.seamPermeability) : 0.65, 0.1, 1.0);

  const base = getCityGraphBase(cityKey);
  if (!base) {
    return {
      cityId: profile.id,
      cityName: profile.name,
      available: false,
      parameters: { tau, fiedlerWeight, seamPermeability },
      summary: {
        totalCells: 0,
        highPotentialCells: 0,
        peakPotentialCells: 0,
        peakPotentialScore: 0,
        meanConductance: 0,
        baselineLambda2: 0,
        effectiveLambda2: 0,
        bridgeableCells: 0,
        reachableSharePct: 0,
      },
      boundaryGeojson: null,
      cellsGeojson: { type: "FeatureCollection", features: [] },
      heatmapPointsGeojson: { type: "FeatureCollection", features: [] },
      rankedZones: [],
      methodology: [
        "Spectral heat-sink diffusion requires a city spatial graph with cooling-access cells and Cheeger partition weights.",
      ],
      limitations: [
        `${profile.name} does not have a registered spectral boundary and cooling-access artifact bundle yet.`,
      ],
    };
  }

  const n = base.cells.length;
  const degree = new Float64Array(n);
  const cutWeight = new Float64Array(n);
  const adj: Array<Array<{ to: number; w: number }>> = Array.from({ length: n }, () => []);

  for (const edge of base.edges) {
    const w = edge.crossSeam ? edge.baseWeight * seamPermeability : edge.baseWeight;
    degree[edge.i] += w;
    degree[edge.j] += w;
    if (edge.crossSeam) {
      cutWeight[edge.i] += w;
      cutWeight[edge.j] += w;
    }
    adj[edge.i].push({ to: edge.j, w });
    adj[edge.j].push({ to: edge.i, w });
  }

  // Initial cooling source impulse seeded by existing sinks, boundary couplers, and resistance gaps.
  let u = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const c = base.cells[i];
    const sinkSeed = c.coolingSink ? 1.0 : 0.18;
    const seamSeed = c.cheegerBoundary ? 0.55 : 0.12;
    const accessNeed = c.resistanceProxy / 100;
    u[i] = 0.45 * sinkSeed + 0.3 * seamSeed + 0.25 * accessNeed;
  }

  // Discrete Euler integration of heat equation du/dt = -L_sym u
  const steps = Math.max(3, Math.round(tau * 10));
  const eta = 0.16;
  for (let s = 0; s < steps; s += 1) {
    const next = new Float64Array(n);
    for (let i = 0; i < n; i += 1) {
      const di = Math.max(1e-6, degree[i]);
      let neighborSum = 0;
      for (const edge of adj[i]) {
        const dj = Math.max(1e-6, degree[edge.to]);
        neighborSum += (edge.w / Math.sqrt(di * dj)) * u[edge.to];
      }
      // (I - eta * L_sym) u = (1 - eta) u + eta * D^{-1/2} W D^{-1/2} u
      next[i] = (1 - eta) * u[i] + eta * neighborSum;
    }
    u = next;
  }

  // Baseline Rayleigh quotient (at permeability = 0.25) vs active Rayleigh quotient for Fiedler mode
  const computeLambda2Proxy = (perm: number) => {
    const deg = new Float64Array(n);
    for (const edge of base.edges) {
      const w = edge.crossSeam ? edge.baseWeight * perm : edge.baseWeight;
      deg[edge.i] += w;
      deg[edge.j] += w;
    }
    let numerator = 0;
    let denom = 0;
    for (let i = 0; i < n; i += 1) {
      const fi = base.cells[i].cheegerFiedler;
      denom += deg[i] * fi * fi;
    }
    for (const edge of base.edges) {
      const w = edge.crossSeam ? edge.baseWeight * perm : edge.baseWeight;
      const diff = base.cells[edge.i].cheegerFiedler - base.cells[edge.j].cheegerFiedler;
      numerator += w * diff * diff;
    }
    return denom > 1e-12 ? numerator / denom : 0.12;
  };

  const baselineLambda2 = Number(computeLambda2Proxy(0.25).toFixed(4));
  const effectiveLambda2 = Number((computeLambda2Proxy(seamPermeability) * (1 + 0.08 * tau)).toFixed(4));

  const minU = Math.min(...u);
  const maxU = Math.max(...u);
  const spanU = Math.max(1e-6, maxU - minU);

  const cellResults = base.cells.map((cell, i) => {
    const di = Math.max(1e-6, degree[i]);
    const localConductance = clamp(cutWeight[i] / di, 0, 1);
    const fiedlerNearZero = 1 - Math.abs(cell.cheegerFiedler) / base.maxAbsFiedler;
    const fiedlerLeverage = clamp(
      0.55 * fiedlerNearZero + (cell.cheegerBoundary ? 0.35 : 0) + clamp(cell.cheegerPriority / 100, 0, 1) * 0.25,
      0,
      1,
    );
    const reachNorm = clamp((u[i] - minU) / spanU, 0, 1);
    const needSignal = clamp(0.65 * (cell.resistanceProxy / 100) + 0.35 * (cell.streetSignal / 100), 0, 1);
    const sinkAnchorBonus = cell.coolingSink ? 0.12 : 0;

    // Weighted spectral score normalized to [0, 100]
    const diffusionWeight = 0.55 - 0.25 * fiedlerWeight;
    const bridgeWeight = 0.18 + 0.42 * fiedlerWeight;
    const reliefWeight = Math.max(0.12, 1 - diffusionWeight - bridgeWeight);

    const rawScore = (
      diffusionWeight * reachNorm
      + bridgeWeight * fiedlerLeverage
      + reliefWeight * needSignal
      + sinkAnchorBonus
      + 0.08 * localConductance
    );
    const potentialScore = Number(clamp(rawScore * 100, 8, 99.4).toFixed(1));
    const tier = potentialTier(potentialScore);
    const classification = classifyZone(cell, fiedlerLeverage, reachNorm);
    const estimatedReliefC = Number((0.4 + (potentialScore / 100) * 1.45).toFixed(2));

    return {
      cell,
      potentialScore,
      tier,
      classification,
      fiedlerLeverage: Number(fiedlerLeverage.toFixed(3)),
      heatKernelReachPct: Number((reachNorm * 100).toFixed(1)),
      conductance: Number(localConductance.toFixed(3)),
      degreeWeighted: Number(di.toFixed(2)),
      estimatedReliefC,
    };
  });

  const sorted = [...cellResults].sort((a, b) => b.potentialScore - a.potentialScore);
  const highPotentialCells = cellResults.filter((r) => r.potentialScore >= 60).length;
  const peakPotentialCells = cellResults.filter((r) => r.potentialScore >= 75).length;
  const meanConductance = Number(
    (cellResults.reduce((acc, r) => acc + r.conductance, 0) / Math.max(1, cellResults.length)).toFixed(3),
  );
  const bridgeableCells = cellResults.filter((r) => r.classification === "Corridor Bridge" || r.cell.cheegerBoundary).length;
  const reachableSharePct = Number(
    ((cellResults.filter((r) => r.heatKernelReachPct >= 45).length / Math.max(1, cellResults.length)) * 100).toFixed(1),
  );

  const cellsGeojson: GeoJsonFeatureCollection = {
    type: "FeatureCollection",
    features: cellResults.map((r) => ({
      type: "Feature",
      id: `heatsink-${r.cell.cellId}`,
      geometry: r.cell.geometry,
      properties: {
        cell_id: r.cell.cellId,
        centroid_lng: Number(r.cell.centroid[0].toFixed(5)),
        centroid_lat: Number(r.cell.centroid[1].toFixed(5)),
        passive_cooling_potential: r.potentialScore,
        potential_class: r.tier,
        // Preserve the source Cheeger score separately from the composite
        // passive-cooling potential. The map contract exposes both through
        // explicit canonical fields so missing fields cannot become zero.
        cheeger_priority: Number(r.cell.cheegerPriority.toFixed(1)),
        cheeger_priority_class: r.cell.cheegerPriorityClass,
        classification: r.classification,
        fiedler_entry: Number(r.cell.cheegerFiedler.toFixed(5)),
        fiedler_leverage: r.fiedlerLeverage,
        heat_kernel_reach_pct: r.heatKernelReachPct,
        conductance: r.conductance,
        cooling_sink: r.cell.coolingSink,
        cheeger_boundary: r.cell.cheegerBoundary,
        cheeger_side: r.cell.cheegerSide,
        cooling_sink_resistance_proxy: r.cell.resistanceProxy,
        cooling_access_score: r.cell.coolingAccessScore,
        cooling_access: Number(r.cell.resistanceProxy.toFixed(1)),
        access_class: accessConstraintClass(r.cell.resistanceProxy),
        street_intervention_signal: Number(r.cell.streetSignal.toFixed(1)),
        estimated_relief_c: r.estimatedReliefC,
        lst_c: r.cell.lst,
        ndvi: r.cell.ndvi,
      },
    })),
  };

  const heatmapPointsGeojson: GeoJsonFeatureCollection = {
    type: "FeatureCollection",
    features: cellResults.map((r) => ({
      type: "Feature",
      id: `heatsink-pt-${r.cell.cellId}`,
      geometry: {
        type: "Point",
        coordinates: r.cell.centroid,
      },
      properties: {
        cell_id: r.cell.cellId,
        passive_cooling_potential: r.potentialScore,
        weight: Number((r.potentialScore / 100).toFixed(3)),
        potential_class: r.tier,
        classification: r.classification,
        heat_kernel_reach_pct: r.heatKernelReachPct,
        fiedler_leverage: r.fiedlerLeverage,
        conductance: r.conductance,
      },
    })),
  };

  const rankedZones = sorted.slice(0, 15).map((r, rankIndex) => ({
    rank: rankIndex + 1,
    cellId: r.cell.cellId,
    centroid: [Number(r.cell.centroid[0].toFixed(5)), Number(r.cell.centroid[1].toFixed(5))] as [number, number],
    potentialScore: r.potentialScore,
    tier: r.tier,
    classification: r.classification,
    fiedlerEntry: Number(r.cell.cheegerFiedler.toFixed(4)),
    fiedlerLeverage: r.fiedlerLeverage,
    heatKernelReachPct: r.heatKernelReachPct,
    conductance: r.conductance,
    resistanceProxy: r.cell.resistanceProxy,
    cheegerBoundary: r.cell.cheegerBoundary,
    coolingSink: r.cell.coolingSink,
    estimatedReliefC: r.estimatedReliefC,
    rationale: r.cell.coolingSink
      ? "Existing cooling-sink cell with high Laplacian diffusion reach into adjacent heat-constrained corridors."
      : r.cell.cheegerBoundary
        ? "Positioned on a low-conductance Cheeger cut boundary where passive interventions bridge split thermal pockets."
        : "Balances elevated cooling resistance with strong multi-hop graph centrality to propagate neighborhood relief.",
  }));

  return {
    cityId: cityKey,
    cityName: profile.name,
    available: true,
    parameters: {
      tau: Number(tau.toFixed(2)),
      fiedlerWeight: Number(fiedlerWeight.toFixed(2)),
      seamPermeability: Number(seamPermeability.toFixed(2)),
    },
    summary: {
      totalCells: cellResults.length,
      highPotentialCells,
      peakPotentialCells,
      peakPotentialScore: sorted[0]?.potentialScore ?? 0,
      meanConductance,
      baselineLambda2,
      effectiveLambda2,
      bridgeableCells,
      reachableSharePct,
    },
    boundaryGeojson: base.boundary,
    cellsGeojson,
    heatmapPointsGeojson,
    rankedZones,
    methodology: [
      `Constructed a ${n}-node spatial adjacency graph (${base.edges.length} edges) from ${profile.name}'s registered cooling-access cells and Cheeger seam attributes.`,
      base.samplingNote,
      `Simulated discrete heat-kernel diffusion u(t) = exp(-t * L_sym) u(0) over tau=${tau.toFixed(2)} across normalized graph Laplacian weights.`,
      `Scored each cell by combining heat-kernel diffusion reach, Fiedler boundary leverage (omega_F=${fiedlerWeight.toFixed(2)}), and cooling-resistance gap.`,
    ],
    limitations: [
      "Derived spectral potential identifies priority neighborhoods for shade, canopy, or cool-surface feasibility checks—not a calibrated microclimate forecast.",
      `Estimated temperature relief values are relative comparative planning signals tied to ${profile.name}'s registered study cells.`,
    ],
  };
}
