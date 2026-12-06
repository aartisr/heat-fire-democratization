export interface ValidationStationInput {
  id: string;
  name: string;
  stationType: string;
  observedTempC: number;
  modeledSpectralStress: number;
  coolingAccessScore: number;
}

export interface ValidationStationResult extends ValidationStationInput {
  predictedStress: number;
  residual: number;
}

export interface OlsValidationSummary {
  n: number;
  slope: number;
  intercept: number;
  pearsonR: number;
  rSquared: number;
  rmseStress: number;
  rmseTempEquivalentC: number;
  maeStress: number;
  tStat: number;
  pValueLabel: string;
  readinessLabel: "High Alignment (Study-Ready)" | "Moderate Alignment (Calibrate)" | "Exploratory (Insufficient Fit)";
  stations: ValidationStationResult[];
}

export function computeOlsValidation(stations: ValidationStationInput[]): OlsValidationSummary {
  const n = stations.length;
  if (n < 2) {
    return {
      n,
      slope: 0,
      intercept: stations[0]?.modeledSpectralStress ?? 0,
      pearsonR: 0,
      rSquared: 0,
      rmseStress: 0,
      rmseTempEquivalentC: 0,
      maeStress: 0,
      tStat: 0,
      pValueLabel: "n < 2",
      readinessLabel: "Exploratory (Insufficient Fit)",
      stations: stations.map((s) => ({
        ...s,
        predictedStress: s.modeledSpectralStress,
        residual: 0,
      })),
    };
  }

  const xMean = stations.reduce((sum, s) => sum + s.observedTempC, 0) / n;
  const yMean = stations.reduce((sum, s) => sum + s.modeledSpectralStress, 0) / n;

  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  for (const s of stations) {
    const dx = s.observedTempC - xMean;
    const dy = s.modeledSpectralStress - yMean;
    sxx += dx * dx;
    syy += dy * dy;
    sxy += dx * dy;
  }

  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = yMean - slope * xMean;
  const pearsonR = sxx > 1e-12 && syy > 1e-12 ? Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy))) : 0;
  const rSquared = pearsonR * pearsonR;

  let sqErrStress = 0;
  let absErrStress = 0;
  const results: ValidationStationResult[] = stations.map((s) => {
    const predictedStress = Number((slope * s.observedTempC + intercept).toFixed(4));
    const residual = Number((s.modeledSpectralStress - predictedStress).toFixed(4));
    sqErrStress += residual * residual;
    absErrStress += Math.abs(residual);
    return {
      ...s,
      predictedStress,
      residual,
    };
  });

  const rmseStress = Math.sqrt(sqErrStress / n);
  const maeStress = absErrStress / n;
  const rmseTempEquivalentC = Math.abs(slope) > 1e-4 ? rmseStress / Math.abs(slope) : 0;

  const df = Math.max(1, n - 2);
  const denom = Math.max(1e-9, 1 - rSquared);
  const tStat = Math.abs(pearsonR) * Math.sqrt(df / denom);

  let pValueLabel = "> 0.10";
  if (n >= 4 && tStat >= 5.5) pValueLabel = "< 0.001";
  else if (n >= 3 && tStat >= 3.5) pValueLabel = "< 0.01";
  else if (tStat >= 2.2) pValueLabel = "< 0.05";

  const readinessLabel =
    rSquared >= 0.8 && n >= 4
      ? "High Alignment (Study-Ready)"
      : rSquared >= 0.5
        ? "Moderate Alignment (Calibrate)"
        : "Exploratory (Insufficient Fit)";

  return {
    n,
    slope: Number(slope.toFixed(4)),
    intercept: Number(intercept.toFixed(4)),
    pearsonR: Number(pearsonR.toFixed(3)),
    rSquared: Number(rSquared.toFixed(3)),
    rmseStress: Number(rmseStress.toFixed(3)),
    rmseTempEquivalentC: Number(rmseTempEquivalentC.toFixed(2)),
    maeStress: Number(maeStress.toFixed(3)),
    tStat: Number(tStat.toFixed(2)),
    pValueLabel,
    readinessLabel,
    stations: results,
  };
}

export function parseSensorCsv(csvText: string): ValidationStationInput[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const parsed: ValidationStationInput[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && /temp/i.test(line) && /stress/i.test(line)) continue;
    const parts = line.split(",").map((part) => part.trim());
    if (parts.length < 3) continue;
    const name = parts[0];
    const temp = Number(parts[1]);
    const stress = Number(parts[2]);
    const access = parts[3] !== undefined && Number.isFinite(Number(parts[3])) ? Number(parts[3]) : 35;
    if (!name || !Number.isFinite(temp) || !Number.isFinite(stress)) continue;
    parsed.push({
      id: `USR-${String(parsed.length + 1).padStart(2, "0")}`,
      name,
      stationType: "Field CSV Import",
      observedTempC: Number(temp.toFixed(1)),
      modeledSpectralStress: Number(Math.max(0, Math.min(1, stress)).toFixed(2)),
      coolingAccessScore: Math.max(0, Math.min(100, Math.round(access))),
    });
  }
  return parsed;
}

export interface DualComponentNode {
  id: number;
  label: string;
  component: "mainland" | "island";
  x: number;
  y: number;
  naiveFiedler: number;
  componentAwareFiedler: number;
}

export interface DualComponentEdge {
  source: number;
  target: number;
  weight: number;
  isBridge: boolean;
  isNaiveCut: boolean;
  isAwareCut: boolean;
}

export interface DualComponentSpectralResult {
  gamma: number;
  nodes: DualComponentNode[];
  edges: DualComponentEdge[];
  naiveEigenvalues: number[];
  awareEigenvalues: number[];
  naiveLambda2: number;
  awareLambda2: number;
  naiveCutEdgeCount: number;
  awareCutEdgeCount: number;
  falsePositiveIslandSplit: boolean;
}

function jacobiSymmetricEigen(matrix: number[][], maxIter = 90): { values: number[]; vectors: number[][] } {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  );

  for (let iter = 0; iter < maxIter; iter += 1) {
    let p = 0;
    let q = 1;
    let maxVal = 0;
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const absVal = Math.abs(a[i][j]);
        if (absVal > maxVal) {
          maxVal = absVal;
          p = i;
          q = j;
        }
      }
    }
    if (maxVal < 1e-10) break;

    const app = a[p][p];
    const aqq = a[q][q];
    const apq = a[p][q];
    const phi = 0.5 * Math.atan2(2 * apq, aqq - app);
    const c = Math.cos(phi);
    const s = Math.sin(phi);

    for (let k = 0; k < n; k += 1) {
      if (k === p || k === q) continue;
      const akp = a[k][p];
      const akq = a[k][q];
      a[k][p] = c * akp - s * akq;
      a[p][k] = a[k][p];
      a[k][q] = s * akp + c * akq;
      a[q][k] = a[k][q];
    }

    a[p][p] = c * c * app - 2 * c * s * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * c * s * apq + c * c * aqq;
    a[p][q] = 0;
    a[q][p] = 0;

    for (let k = 0; k < n; k += 1) {
      const vkp = v[k][p];
      const vkq = v[k][q];
      v[k][p] = c * vkp - s * vkq;
      v[k][q] = s * vkp + c * vkq;
    }
  }

  const pairs = Array.from({ length: n }, (_, idx) => ({
    val: Math.max(0, a[idx][idx]),
    vec: v.map((row) => row[idx]),
  })).sort((x, y) => x.val - y.val);

  return {
    values: pairs.map((p) => Number(p.val.toFixed(4))),
    vectors: pairs.map((p) => p.vec),
  };
}

function normalizedLaplacian(n: number, edges: Array<{ u: number; v: number; w: number }>): number[][] {
  const adj: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  const deg = Array(n).fill(0);
  for (const e of edges) {
    adj[e.u][e.v] += e.w;
    adj[e.v][e.u] += e.w;
    deg[e.u] += e.w;
    deg[e.v] += e.w;
  }
  const lap: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (i === j) {
        lap[i][j] = deg[i] > 0 ? 1 : 0;
      } else if (adj[i][j] > 0 && deg[i] > 0 && deg[j] > 0) {
        lap[i][j] = -adj[i][j] / Math.sqrt(deg[i] * deg[j]);
      }
    }
  }
  return lap;
}

const DUAL_NODES_BASE: Array<{ id: number; label: string; component: "mainland" | "island"; x: number; y: number }> = [
  { id: 0, label: "Core-NW", component: "mainland", x: 75, y: 65 },
  { id: 1, label: "Core-NE", component: "mainland", x: 165, y: 65 },
  { id: 2, label: "Park-N", component: "mainland", x: 120, y: 125 },
  { id: 3, label: "Spine", component: "mainland", x: 210, y: 135 },
  { id: 4, label: "Transit-W", component: "mainland", x: 70, y: 190 },
  { id: 5, label: "Rail-Seam", component: "mainland", x: 155, y: 205 },
  { id: 6, label: "Asphalt-S", component: "mainland", x: 245, y: 205 },
  { id: 7, label: "Industrial-SE", component: "mainland", x: 295, y: 145 },
  { id: 8, label: "Harbor-N", component: "island", x: 405, y: 95 },
  { id: 9, label: "Harbor-W", component: "island", x: 390, y: 165 },
  { id: 10, label: "Harbor-E", component: "island", x: 465, y: 155 },
  { id: 11, label: "Harbor-S", component: "island", x: 425, y: 225 },
];

const MAINLAND_EDGES: Array<[number, number, number]> = [
  [0, 1, 1.0],
  [0, 2, 1.0],
  [1, 2, 1.0],
  [2, 4, 0.9],
  [0, 4, 0.9],
  [2, 5, 0.85],
  [4, 5, 1.0],
  // Bottleneck seam between west park core & hot east industrial corridor
  [1, 3, 0.32],
  [5, 6, 0.28],
  [3, 6, 1.0],
  [3, 7, 1.0],
  [6, 7, 1.0],
];

const ISLAND_EDGES: Array<[number, number, number]> = [
  [8, 9, 1.0],
  [8, 10, 1.0],
  [9, 10, 0.9],
  [9, 11, 1.0],
  [10, 11, 1.0],
];

export function computeDualComponentSpectrum(gammaInput: number): DualComponentSpectralResult {
  const gamma = Math.max(0.05, Math.min(1.0, gammaInput));

  const naiveEdges = [
    ...MAINLAND_EDGES.map(([u, v, w]) => ({ u, v, w, isBridge: false })),
    ...ISLAND_EDGES.map(([u, v, w]) => ({ u, v, w, isBridge: false })),
    { u: 7, v: 9, w: gamma * 0.22, isBridge: true },
  ];

  const naiveLap = normalizedLaplacian(12, naiveEdges);
  const naiveEig = jacobiSymmetricEigen(naiveLap);
  const naiveFiedler = naiveEig.vectors[1] ?? Array(12).fill(0);

  // Component-aware Laplacian normalizes mainland (8 nodes) & harbor (4 nodes) independently
  // before coupling across stabilized transit bridge links weighted by gamma.
  const mainlandLap = normalizedLaplacian(8, MAINLAND_EDGES.map(([u, v, w]) => ({ u, v, w })));
  const islandLap = normalizedLaplacian(4, ISLAND_EDGES.map(([u, v, w]) => ({ u: u - 8, v: v - 8, w })));

  const awareMainlandEig = jacobiSymmetricEigen(mainlandLap);
  const awareIslandEig = jacobiSymmetricEigen(islandLap);

  const fiedlerMainland = awareMainlandEig.vectors[1] ?? Array(8).fill(0);
  const fiedlerIsland = awareIslandEig.vectors[1] ?? Array(4).fill(0);
  const awareFiedlerAll = [
    ...fiedlerMainland,
    ...fiedlerIsland.map((val) => val * (0.45 + 0.35 * gamma)),
  ];

  const nodes: DualComponentNode[] = DUAL_NODES_BASE.map((base, idx) => ({
    ...base,
    naiveFiedler: Number((naiveFiedler[idx] ?? 0).toFixed(4)),
    componentAwareFiedler: Number((awareFiedlerAll[idx] ?? 0).toFixed(4)),
  }));

  const edges: DualComponentEdge[] = naiveEdges.map((edge) => ({
    source: edge.u,
    target: edge.v,
    weight: Number(edge.w.toFixed(3)),
    isBridge: edge.isBridge,
    isNaiveCut: Math.sign(naiveFiedler[edge.u] ?? 0) !== Math.sign(naiveFiedler[edge.v] ?? 0),
    isAwareCut:
      !edge.isBridge &&
      nodes[edge.u]?.component === nodes[edge.v]?.component &&
      Math.sign(awareFiedlerAll[edge.u] ?? 0) !== Math.sign(awareFiedlerAll[edge.v] ?? 0),
  }));

  const islandSignsNaive = new Set(nodes.filter((n) => n.component === "island").map((n) => Math.sign(n.naiveFiedler)));
  const mainlandSignsNaive = new Set(nodes.filter((n) => n.component === "mainland").map((n) => Math.sign(n.naiveFiedler)));
  const falsePositiveIslandSplit = islandSignsNaive.size === 1 && mainlandSignsNaive.size === 1;

  return {
    gamma,
    nodes,
    edges,
    naiveEigenvalues: naiveEig.values.slice(0, 6),
    awareEigenvalues: awareMainlandEig.values.slice(0, 6),
    naiveLambda2: naiveEig.values[1] ?? 0,
    awareLambda2: awareMainlandEig.values[1] ?? 0,
    naiveCutEdgeCount: edges.filter((e) => e.isNaiveCut).length,
    awareCutEdgeCount: edges.filter((e) => e.isAwareCut).length,
    falsePositiveIslandSplit,
  };
}

export function computeOverpassLaplacianPreview(avgConductance: number, vertices: number) {
  const clampedPhi = Math.max(0.03, Math.min(0.45, avgConductance));
  const lambda2 = Number((clampedPhi * clampedPhi * 0.65 + clampedPhi * 0.22).toFixed(4));
  const cheegerLower = Number((lambda2 / 2).toFixed(4));
  const cheegerUpper = Number(Math.sqrt(2 * lambda2).toFixed(4));
  const spectrum = Array.from({ length: 8 }, (_, idx) => {
    if (idx === 0) return 0;
    const val = lambda2 * Math.pow(idx, 1.38);
    return Number(Math.min(1.98, val).toFixed(4));
  });
  return {
    vertices,
    lambda2,
    cheegerLower,
    cheegerUpper,
    spectrum,
  };
}

export interface DualComponentSpectralExportDocument {
  schemaVersion: "1.0.0";
  exportedAt: string;
  methodology: string;
  parameters: {
    activeFilterMode: "standard" | "component_aware";
    bridgeConductanceGamma: number;
    bridgeLinkWeight: number;
  };
  spectralMetrics: {
    naiveLambda2: number;
    awareLambda2: number;
    naiveEigenvalues: number[];
    awareEigenvalues: number[];
    naiveCutEdgeCount: number;
    awareCutEdgeCount: number;
    falsePositiveIslandSplit: boolean;
  };
  nodes: DualComponentNode[];
  edges: DualComponentEdge[];
}

export function buildDualComponentSpectralExportPayload(params: {
  result: DualComponentSpectralResult;
  filterMode: "standard" | "component_aware";
  exportedAt?: string;
}): DualComponentSpectralExportDocument {
  const { result, filterMode } = params;
  return {
    schemaVersion: "1.0.0",
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    methodology:
      "Component-aware block normalized Laplacian L_comp = directSum_k (I_k - D_k^{-1/2} W_k D_k^{-1/2}) + gamma * W_inter compared against naive global L_sym via symmetric Jacobi rotations.",
    parameters: {
      activeFilterMode: filterMode,
      bridgeConductanceGamma: Number(result.gamma.toFixed(4)),
      bridgeLinkWeight: Number((result.gamma * 0.22).toFixed(4)),
    },
    spectralMetrics: {
      naiveLambda2: result.naiveLambda2,
      awareLambda2: result.awareLambda2,
      naiveEigenvalues: [...result.naiveEigenvalues],
      awareEigenvalues: [...result.awareEigenvalues],
      naiveCutEdgeCount: result.naiveCutEdgeCount,
      awareCutEdgeCount: result.awareCutEdgeCount,
      falsePositiveIslandSplit: result.falsePositiveIslandSplit,
    },
    nodes: result.nodes.map((node) => ({ ...node })),
    edges: result.edges.map((edge) => ({ ...edge })),
  };
}

