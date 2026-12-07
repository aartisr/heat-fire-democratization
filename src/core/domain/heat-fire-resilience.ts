import type { NeighborhoodTract } from '../../shared/schemas/heat.ts';

/**
 * Heat–fire resilience analysis.
 *
 * This is an auditable planning proxy, not CFD, fire-behaviour modelling, or
 * an evacuation guarantee. It ports the useful structural ideas from Urban
 * Heat Democratization into the tract-level TypeScript product: normalized
 * thermal evidence, a conductance graph, a spectral bottleneck, least-cost
 * access, seeded percolation, and explicit uncertainty metadata.
 */
export interface HeatFireResilienceResult {
  methodVersion: string;
  truthStatus: 'derived' | 'planning_proxy';
  thermalNormalization: { minC: number; maxC: number; method: string };
  algebraicConnectivity: number;
  bottleneckConductance: number;
  bottleneckTractIds: string[];
  meanCoolingAccess: number;
  priorityScore: number;
  sinkCount: number;
  percolation: Array<{ retentionProbability: number; reachableShare: number }>;
  sinkReliability: number;
  sinkReliabilityInterval: [number, number];
  uncertainty: { trials: number; seed: number; intervalMethod: string };
  limitations: string[];
}

type Edge = { a: number; b: number; weight: number; cost: number };

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const round = (value: number, digits = 3) => Number(value.toFixed(digits));

function normalize(values: number[]): { values: number[]; min: number; max: number } {
  const finite = values.filter(Number.isFinite);
  const min = finite.length ? Math.min(...finite) : 0;
  const max = finite.length ? Math.max(...finite) : 1;
  const span = Math.max(0.001, max - min);
  return { values: values.map((value) => clamp((value - min) / span)), min, max };
}

function distance(a: NeighborhoodTract, b: NeighborhoodTract): number {
  return Math.max(0.001, Math.hypot(a.centroid[0] - b.centroid[0], a.centroid[1] - b.centroid[1]));
}

function buildGraph(tracts: NeighborhoodTract[], heat: number[]): Edge[] {
  const edges: Edge[] = [];
  for (let i = 0; i < tracts.length; i += 1) {
    const nearest = tracts
      .map((tract, j) => ({ j, d: j === i ? Infinity : distance(tracts[i], tract) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, Math.min(3, Math.max(1, tracts.length - 1)));
    for (const { j, d } of nearest) {
      const a = Math.min(i, j);
      const b = Math.max(i, j);
      if (edges.some((edge) => edge.a === a && edge.b === b)) continue;
      const canopy = clamp((tracts[i].treeCanopyPct + tracts[j].treeCanopyPct) / 200);
      const gradient = Math.abs(heat[i] - heat[j]);
      const weight = Math.max(0.001, Math.exp(-2.2 * gradient) * (0.65 + 0.7 * canopy));
      edges.push({ a, b, weight, cost: d / weight });
    }
  }
  return edges;
}

function matrixForGraph(size: number, edges: Edge[]): number[][] {
  const degrees = Array.from({ length: size }, () => 0);
  const matrix = Array.from({ length: size }, () => Array.from({ length: size }, () => 0));
  for (const edge of edges) {
    degrees[edge.a] += edge.weight;
    degrees[edge.b] += edge.weight;
    matrix[edge.a][edge.b] -= edge.weight;
    matrix[edge.b][edge.a] -= edge.weight;
  }
  for (let i = 0; i < size; i += 1) matrix[i][i] += degrees[i];
  return matrix.map((row, i) => row.map((value, j) => {
    const di = degrees[i] > 0 ? Math.sqrt(degrees[i]) : 1;
    const dj = degrees[j] > 0 ? Math.sqrt(degrees[j]) : 1;
    return value / (di * dj);
  }));
}

function eigenpairs(matrix: number[][]): { values: number[]; vectors: number[][] } {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const vectors: number[][] = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  for (let iteration = 0; iteration < 80 * Math.max(1, n); iteration += 1) {
    let p = 0; let q = 0; let max = 0;
    for (let i = 0; i < n; i += 1) for (let j = i + 1; j < n; j += 1) if (Math.abs(a[i][j]) > max) { max = Math.abs(a[i][j]); p = i; q = j; }
    if (max < 1e-8) break;
    const theta = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]);
    const c = Math.cos(theta); const s = Math.sin(theta);
    for (let k = 0; k < n; k += 1) { const apk = a[p][k]; const aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
    for (let k = 0; k < n; k += 1) { const akp = a[k][p]; const akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
    for (let k = 0; k < n; k += 1) { const vkp = vectors[k][p]; const vkq = vectors[k][q]; vectors[k][p] = c * vkp - s * vkq; vectors[k][q] = s * vkp + c * vkq; }
  }
  return { values: a.map((row, i) => row[i]), vectors };
}

function conductance(size: number, edges: Edge[], side: Set<number>): number {
  const volumeA = edges.reduce((sum, edge) => sum + (side.has(edge.a) ? edge.weight : 0) + (side.has(edge.b) ? edge.weight : 0), 0);
  const volumeB = edges.reduce((sum, edge) => sum + (!side.has(edge.a) ? edge.weight : 0) + (!side.has(edge.b) ? edge.weight : 0), 0);
  const cut = edges.reduce((sum, edge) => sum + (side.has(edge.a) !== side.has(edge.b) ? edge.weight : 0), 0);
  return cut / Math.max(0.001, Math.min(volumeA, volumeB));
}

function accessScores(size: number, edges: Edge[], sinks: Set<number>): number[] {
  const distances = Array.from({ length: size }, () => Infinity);
  for (const sink of sinks) distances[sink] = 0;
  for (let pass = 0; pass < size; pass += 1) for (const edge of edges) {
    distances[edge.a] = Math.min(distances[edge.a], distances[edge.b] + edge.cost);
    distances[edge.b] = Math.min(distances[edge.b], distances[edge.a] + edge.cost);
  }
  const finite = distances.filter(Number.isFinite);
  const max = Math.max(...finite, 1);
  return distances.map((value) => Number.isFinite(value) ? clamp(1 - value / max) : 0);
}

function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
}

function percolation(size: number, edges: Edge[], sinks: Set<number>, p: number, trials: number, rng: () => number): number[] {
  const results: number[] = [];
  for (let trial = 0; trial < trials; trial += 1) {
    const kept = edges.filter(() => rng() < p);
    const reached = new Set(sinks);
    for (let pass = 0; pass < size; pass += 1) for (const edge of kept) {
      if (reached.has(edge.a) || reached.has(edge.b)) { reached.add(edge.a); reached.add(edge.b); }
    }
    results.push(reached.size / Math.max(1, size));
  }
  return results;
}

export function analyzeHeatFireResilience(tracts: NeighborhoodTract[], seed = 42): HeatFireResilienceResult {
  if (tracts.length < 2) {
    return { methodVersion: 'HF-RES-1.0', truthStatus: 'planning_proxy', thermalNormalization: { minC: 0, maxC: 0, method: 'insufficient tract sample' }, algebraicConnectivity: 0, bottleneckConductance: 0, bottleneckTractIds: [], meanCoolingAccess: 0, priorityScore: 0, sinkCount: 0, percolation: [], sinkReliability: 0, sinkReliabilityInterval: [0, 0], uncertainty: { trials: 0, seed, intervalMethod: 'not available' }, limitations: ['At least two tracts are required for a connectivity estimate.'] };
  }
  const normalized = normalize(tracts.map((tract) => tract.landSurfaceTempC));
  const edges = buildGraph(tracts, normalized.values);
  const sinks = new Set(tracts.map((tract, index) => ({ index, score: tract.treeCanopyPct - normalized.values[index] * 20 })).sort((a, b) => b.score - a.score).slice(0, Math.max(1, Math.ceil(tracts.length * 0.2))).map((item) => item.index));
  const access = accessScores(tracts.length, edges, sinks);
  const laplacian = matrixForGraph(tracts.length, edges);
  const spectrum = eigenpairs(laplacian);
  const order = [...Array(tracts.length).keys()].sort((a, b) => (spectrum.vectors[a][1] ?? 0) - (spectrum.vectors[b][1] ?? 0));
  let bestPhi = Infinity; let bestSide = new Set<number>();
  for (let cut = 1; cut < order.length; cut += 1) { const side = new Set(order.slice(0, cut)); const phi = conductance(tracts.length, edges, side); if (phi < bestPhi) { bestPhi = phi; bestSide = side; } }
  const heatPriority = normalized.values.reduce((sum, value) => sum + value, 0) / normalized.values.length;
  const accessMean = access.reduce((sum, value) => sum + value, 0) / access.length;
  const rng = seeded(seed); const pValues = [0.5, 0.65, 0.8, 0.95]; const trialValues = pValues.map((p) => percolation(tracts.length, edges, sinks, p, 64, rng));
  const reliabilityTrials = trialValues[2]; const reliability = reliabilityTrials.reduce((sum, value) => sum + value, 0) / reliabilityTrials.length;
  const standardError = Math.sqrt(Math.max(0, reliability * (1 - reliability)) / reliabilityTrials.length);
  return { methodVersion: 'HF-RES-1.0', truthStatus: 'planning_proxy', thermalNormalization: { minC: round(normalized.min, 2), maxC: round(normalized.max, 2), method: 'min-max normalization of tract surface temperature' }, algebraicConnectivity: round(Math.max(0, spectrum.values.sort((a, b) => a - b)[1] ?? 0)), bottleneckConductance: round(Math.max(0, bestPhi)), bottleneckTractIds: [...bestSide].map((index) => tracts[index].id), meanCoolingAccess: round(accessMean), priorityScore: round(clamp(0.65 * heatPriority + 0.35 * (1 - accessMean))), sinkCount: sinks.size, percolation: pValues.map((p, index) => ({ retentionProbability: p, reachableShare: round(trialValues[index].reduce((sum, value) => sum + value, 0) / trialValues[index].length) })), sinkReliability: round(reliability), sinkReliabilityInterval: [round(clamp(reliability - 1.96 * standardError)), round(clamp(reliability + 1.96 * standardError))], uncertainty: { trials: 64, seed, intervalMethod: 'normal approximation around seeded Monte Carlo mean at p=0.80' }, limitations: ['Tract centroids are a spatial proxy for a raster graph.', 'Connectivity weights are planning conductance, not wind, flame, smoke, or traffic physics.', 'Cooling sinks are inferred from canopy and relative heat; verify them against real facilities and evacuation plans.', 'Use for prioritization and comparison, not emergency dispatch or life-safety guarantees.'] };
}
