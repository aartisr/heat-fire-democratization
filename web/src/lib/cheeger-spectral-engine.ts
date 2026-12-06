export type TopologyPresetId = "boston-corridor" | "two-cluster-bottleneck" | "riverfront-grid";

export interface SpectralGraphNodeInput {
  id: string;
  label: string;
  district: string;
  cluster: "hot" | "bridge" | "cool";
  surfaceTempC: number;
  canopyPct: number;
}

export interface SpectralGraphEdgeInput {
  source: string;
  target: string;
  weight: number;
  isBottleneckBridge?: boolean;
  isUserAdded?: boolean;
}

export interface TopologyPreset {
  id: TopologyPresetId;
  name: string;
  subtitle: string;
  nodes: SpectralGraphNodeInput[];
  edges: SpectralGraphEdgeInput[];
}

export interface ComputedSpectralNode extends SpectralGraphNodeInput {
  index: number;
  degree: number;
  fiedlerV2: number;
  spectralV3: number;
  rank: number;
  partition: "S" | "S_bar";
  isCutBoundaryNode: boolean;
}

export interface ComputedSpectralEdge extends SpectralGraphEdgeInput {
  effectiveWeight: number;
  isCutEdge: boolean;
}

export interface SweepStep {
  k: number;
  cutNodeId: string;
  cutNodeLabel: string;
  fiedlerThreshold: number;
  cutWeight: number;
  volS: number;
  volSBar: number;
  conductance: number;
  cutEdgeCount: number;
}

export interface CheegerSpectralAnalysis {
  presetId: TopologyPresetId;
  nodes: ComputedSpectralNode[];
  edges: ComputedSpectralEdge[];
  eigenvalues: number[];
  lambda2: number;
  cheegerConstant: number;
  cheegerLowerBound: number;
  cheegerUpperBound: number;
  inequalityHolds: boolean;
  optimalCutIndex: number;
  activeCutIndex: number;
  activeCutConductance: number;
  activeCutWeight: number;
  activeCutEdgeCount: number;
  activeVolS: number;
  activeVolSBar: number;
  sweep: SweepStep[];
}

export const TOPOLOGY_PRESETS: TopologyPreset[] = [
  {
    id: "boston-corridor",
    name: "Boston Heat Corridor & Harbor",
    subtitle: "Asphalt heat core coupled to Emerald Necklace parks & coastal sinks across narrow shade bridges.",
    nodes: [
      { id: "N1", label: "Nubian Sq", district: "Heat Core", cluster: "hot", surfaceTempC: 40.4, canopyPct: 9 },
      { id: "N2", label: "Melnea Cass", district: "Heat Core", cluster: "hot", surfaceTempC: 39.8, canopyPct: 11 },
      { id: "N3", label: "Newmarket", district: "Heat Core", cluster: "hot", surfaceTempC: 41.1, canopyPct: 7 },
      { id: "N4", label: "Dudley St", district: "Heat Core", cluster: "hot", surfaceTempC: 39.2, canopyPct: 13 },
      { id: "N5", label: "Uphams Cnr", district: "Heat Core", cluster: "hot", surfaceTempC: 38.9, canopyPct: 15 },
      { id: "N6", label: "Blue Hill Av", district: "Heat Core", cluster: "hot", surfaceTempC: 39.6, canopyPct: 12 },
      { id: "B1", label: "Malcolm X Corridor", district: "Seam Bridge", cluster: "bridge", surfaceTempC: 36.8, canopyPct: 22 },
      { id: "B2", label: "Columbia Rd Seam", district: "Seam Bridge", cluster: "bridge", surfaceTempC: 36.2, canopyPct: 25 },
      { id: "C1", label: "Franklin Park", district: "Cooling Sink", cluster: "cool", surfaceTempC: 31.2, canopyPct: 68 },
      { id: "C2", label: "Jamaica Pond", district: "Cooling Sink", cluster: "cool", surfaceTempC: 30.6, canopyPct: 72 },
      { id: "C3", label: "Arnold Arb", district: "Cooling Sink", cluster: "cool", surfaceTempC: 30.9, canopyPct: 74 },
      { id: "C4", label: "Savin Hill", district: "Cooling Sink", cluster: "cool", surfaceTempC: 32.4, canopyPct: 48 },
      { id: "C5", label: "Carson Beach", district: "Cooling Sink", cluster: "cool", surfaceTempC: 31.8, canopyPct: 44 },
      { id: "C6", label: "Harbor Point", district: "Cooling Sink", cluster: "cool", surfaceTempC: 31.5, canopyPct: 51 },
    ],
    edges: [
      { source: "N1", target: "N2", weight: 0.95 },
      { source: "N1", target: "N4", weight: 0.92 },
      { source: "N2", target: "N3", weight: 0.88 },
      { source: "N2", target: "N4", weight: 0.85 },
      { source: "N3", target: "N5", weight: 0.9 },
      { source: "N4", target: "N5", weight: 0.86 },
      { source: "N4", target: "N6", weight: 0.94 },
      { source: "N5", target: "N6", weight: 0.88 },
      { source: "N1", target: "N6", weight: 0.78 },
      { source: "N2", target: "B1", weight: 0.55, isBottleneckBridge: true },
      { source: "N4", target: "B1", weight: 0.5, isBottleneckBridge: true },
      { source: "N5", target: "B2", weight: 0.45, isBottleneckBridge: true },
      { source: "B1", target: "C1", weight: 0.48, isBottleneckBridge: true },
      { source: "B2", target: "C4", weight: 0.42, isBottleneckBridge: true },
      { source: "C1", target: "C2", weight: 0.95 },
      { source: "C1", target: "C3", weight: 0.92 },
      { source: "C2", target: "C3", weight: 0.89 },
      { source: "C1", target: "C4", weight: 0.82 },
      { source: "C4", target: "C5", weight: 0.91 },
      { source: "C5", target: "C6", weight: 0.88 },
      { source: "C4", target: "C6", weight: 0.85 },
    ],
  },
  {
    id: "two-cluster-bottleneck",
    name: "Dual-District Cheeger Bottleneck",
    subtitle: "Canonical two-cluster urban topology illustrating spectral partition cuts across a single shade bottleneck.",
    nodes: [
      { id: "H1", label: "Asphalt Lot A", district: "West Heat Basin", cluster: "hot", surfaceTempC: 41.3, canopyPct: 6 },
      { id: "H2", label: "Transit Hub W", district: "West Heat Basin", cluster: "hot", surfaceTempC: 40.5, canopyPct: 8 },
      { id: "H3", label: "Rail Yard", district: "West Heat Basin", cluster: "hot", surfaceTempC: 41.0, canopyPct: 5 },
      { id: "H4", label: "Strip Mall", district: "West Heat Basin", cluster: "hot", surfaceTempC: 39.9, canopyPct: 10 },
      { id: "H5", label: "Rowhouses W", district: "West Heat Basin", cluster: "hot", surfaceTempC: 39.4, canopyPct: 14 },
      { id: "H6", label: "Schoolyard W", district: "West Heat Basin", cluster: "hot", surfaceTempC: 39.7, canopyPct: 12 },
      { id: "G1", label: "Canopy Gate", district: "Bottleneck Neck", cluster: "bridge", surfaceTempC: 35.8, canopyPct: 28 },
      { id: "K1", label: "Civic Woods", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 30.8, canopyPct: 71 },
      { id: "K2", label: "Wetland Basin", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 30.2, canopyPct: 76 },
      { id: "K3", label: "Greenway N", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 31.4, canopyPct: 62 },
      { id: "K4", label: "Greenway S", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 31.7, canopyPct: 58 },
      { id: "K5", label: "River Meadow", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 30.9, canopyPct: 66 },
      { id: "K6", label: "Library Plaza", district: "East Cool Sanctuary", cluster: "cool", surfaceTempC: 32.1, canopyPct: 54 },
    ],
    edges: [
      { source: "H1", target: "H2", weight: 0.95 },
      { source: "H1", target: "H3", weight: 0.9 },
      { source: "H2", target: "H4", weight: 0.88 },
      { source: "H3", target: "H4", weight: 0.92 },
      { source: "H4", target: "H5", weight: 0.9 },
      { source: "H5", target: "H6", weight: 0.93 },
      { source: "H2", target: "H6", weight: 0.86 },
      { source: "H1", target: "H5", weight: 0.84 },
      { source: "H6", target: "G1", weight: 0.36, isBottleneckBridge: true },
      { source: "G1", target: "K1", weight: 0.36, isBottleneckBridge: true },
      { source: "K1", target: "K2", weight: 0.94 },
      { source: "K1", target: "K3", weight: 0.9 },
      { source: "K2", target: "K5", weight: 0.91 },
      { source: "K3", target: "K4", weight: 0.88 },
      { source: "K4", target: "K5", weight: 0.89 },
      { source: "K4", target: "K6", weight: 0.92 },
      { source: "K1", target: "K6", weight: 0.85 },
      { source: "K3", target: "K5", weight: 0.84 },
    ],
  },
  {
    id: "riverfront-grid",
    name: "Riverfront Grid & Arterial Seam",
    subtitle: "Structured street grid split by an unshaded highway barrier limiting thermal diffusion to river parks.",
    nodes: [
      { id: "R1", label: "Block A1", district: "Inland Grid", cluster: "hot", surfaceTempC: 39.8, canopyPct: 10 },
      { id: "R2", label: "Block A2", district: "Inland Grid", cluster: "hot", surfaceTempC: 40.2, canopyPct: 8 },
      { id: "R3", label: "Block A3", district: "Inland Grid", cluster: "hot", surfaceTempC: 39.5, canopyPct: 12 },
      { id: "R4", label: "Block B1", district: "Inland Grid", cluster: "hot", surfaceTempC: 38.9, canopyPct: 15 },
      { id: "R5", label: "Block B2", district: "Inland Grid", cluster: "hot", surfaceTempC: 39.3, canopyPct: 14 },
      { id: "R6", label: "Block B3", district: "Inland Grid", cluster: "hot", surfaceTempC: 38.7, canopyPct: 17 },
      { id: "R7", label: "Overpass N", district: "Arterial Seam", cluster: "bridge", surfaceTempC: 37.9, canopyPct: 18 },
      { id: "R8", label: "Overpass S", district: "Arterial Seam", cluster: "bridge", surfaceTempC: 37.4, canopyPct: 20 },
      { id: "P1", label: "Park C1", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 32.1, canopyPct: 52 },
      { id: "P2", label: "Park C2", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 31.6, canopyPct: 58 },
      { id: "P3", label: "Park C3", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 31.8, canopyPct: 56 },
      { id: "P4", label: "Riverbank D1", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 30.5, canopyPct: 68 },
      { id: "P5", label: "Riverbank D2", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 30.1, canopyPct: 72 },
      { id: "P6", label: "Riverbank D3", district: "Riverfront Belt", cluster: "cool", surfaceTempC: 30.4, canopyPct: 69 },
    ],
    edges: [
      { source: "R1", target: "R2", weight: 0.9 },
      { source: "R2", target: "R3", weight: 0.9 },
      { source: "R4", target: "R5", weight: 0.9 },
      { source: "R5", target: "R6", weight: 0.9 },
      { source: "R1", target: "R4", weight: 0.88 },
      { source: "R2", target: "R5", weight: 0.88 },
      { source: "R3", target: "R6", weight: 0.88 },
      { source: "R4", target: "R7", weight: 0.42, isBottleneckBridge: true },
      { source: "R6", target: "R8", weight: 0.42, isBottleneckBridge: true },
      { source: "R7", target: "P1", weight: 0.42, isBottleneckBridge: true },
      { source: "R8", target: "P3", weight: 0.42, isBottleneckBridge: true },
      { source: "P1", target: "P2", weight: 0.9 },
      { source: "P2", target: "P3", weight: 0.9 },
      { source: "P4", target: "P5", weight: 0.92 },
      { source: "P5", target: "P6", weight: 0.92 },
      { source: "P1", target: "P4", weight: 0.88 },
      { source: "P2", target: "P5", weight: 0.88 },
      { source: "P3", target: "P6", weight: 0.88 },
    ],
  },
];

/**
 * Computes all eigenvalues and eigenvectors of a real symmetric matrix A via Jacobi rotations.
 * Returns eigenpairs sorted ascending by eigenvalue.
 */
function jacobiEigenSymmetric(matrix: number[][]): { eigenvalues: number[]; eigenvectors: number[][] } {
  const n = matrix.length;
  const a: number[][] = matrix.map((row) => [...row]);
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0)),
  );

  const maxIterations = 80 * n * n;
  for (let iter = 0; iter < maxIterations; iter += 1) {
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

    for (let i = 0; i < n; i += 1) {
      if (i !== p && i !== q) {
        const aip = a[i][p];
        const aiq = a[i][q];
        a[i][p] = c * aip - s * aiq;
        a[p][i] = a[i][p];
        a[i][q] = s * aip + c * aiq;
        a[q][i] = a[i][q];
      }
    }

    a[p][p] = c * c * app - 2 * s * c * apq + s * s * aqq;
    a[q][q] = s * s * app + 2 * s * c * apq + c * c * aqq;
    a[p][q] = 0;
    a[q][p] = 0;

    for (let i = 0; i < n; i += 1) {
      const vip = v[i][p];
      const viq = v[i][q];
      v[i][p] = c * vip - s * viq;
      v[i][q] = s * vip + c * viq;
    }
  }

  const pairs = Array.from({ length: n }, (_, idx) => ({
    eigenvalue: Math.max(0, a[idx][idx]),
    vector: v.map((row) => row[idx]),
  })).sort((lhs, rhs) => lhs.eigenvalue - rhs.eigenvalue);

  return {
    eigenvalues: pairs.map((item) => item.eigenvalue),
    eigenvectors: pairs.map((item) => item.vector),
  };
}

export function analyzeCheegerSpectralGraph(params: {
  presetId: TopologyPresetId;
  bridgeConductance: number;
  extraBridges: Array<{ source: string; target: string }>;
  manualCutIndex?: number | null;
}): CheegerSpectralAnalysis {
  const preset = TOPOLOGY_PRESETS.find((item) => item.id === params.presetId) ?? TOPOLOGY_PRESETS[0];
  const n = preset.nodes.length;
  const indexById = new Map(preset.nodes.map((node, index) => [node.id, index]));

  const combinedEdges: SpectralGraphEdgeInput[] = [
    ...preset.edges,
    ...params.extraBridges.map((bridge) => ({
      source: bridge.source,
      target: bridge.target,
      weight: 0.72,
      isBottleneckBridge: true,
      isUserAdded: true,
    })),
  ];

  const adjacency = Array.from({ length: n }, () => Array.from({ length: n }, () => 0));
  const scaledEdges: Array<SpectralGraphEdgeInput & { effectiveWeight: number }> = [];

  for (const edge of combinedEdges) {
    const i = indexById.get(edge.source);
    const j = indexById.get(edge.target);
    if (i === undefined || j === undefined || i === j) continue;
    const effectiveWeight = edge.isBottleneckBridge
      ? Number((edge.weight * params.bridgeConductance).toFixed(4))
      : edge.weight;
    adjacency[i][j] += effectiveWeight;
    adjacency[j][i] += effectiveWeight;
    scaledEdges.push({ ...edge, effectiveWeight });
  }

  const degrees = adjacency.map((row) => row.reduce((sum, w) => sum + w, 0));

  // Symmetric normalized Laplacian L_sym = I - D^(-1/2) * W * D^(-1/2)
  const lSym = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => {
      if (i === j) return degrees[i] > 0 ? 1 : 0;
      if (adjacency[i][j] === 0 || degrees[i] === 0 || degrees[j] === 0) return 0;
      return -adjacency[i][j] / Math.sqrt(degrees[i] * degrees[j]);
    }),
  );

  const { eigenvalues, eigenvectors } = jacobiEigenSymmetric(lSym);
  const lambda2 = eigenvalues[1] ?? 0;

  // Generalized eigenvectors v = D^(-1/2) * u for L_rw / Cheeger sweep
  const rawV2 = (eigenvectors[1] ?? Array(n).fill(0)).map((val, i) =>
    degrees[i] > 0 ? val / Math.sqrt(degrees[i]) : 0,
  );
  const rawV3 = (eigenvectors[2] ?? Array(n).fill(0)).map((val, i) =>
    degrees[i] > 0 ? val / Math.sqrt(degrees[i]) : 0,
  );

  // Orient v2 consistently so hot nodes sit on negative side (S) and cool sinks on positive side (S_bar)
  let hotSum = 0;
  let coolSum = 0;
  preset.nodes.forEach((node, i) => {
    if (node.cluster === "hot") hotSum += rawV2[i];
    if (node.cluster === "cool") coolSum += rawV2[i];
  });
  const signFlip = hotSum > coolSum ? -1 : 1;
  const v2 = rawV2.map((val) => val * signFlip);
  const v3 = rawV3;

  // Sort nodes ascending by Fiedler value v2
  const sortedIndices = Array.from({ length: n }, (_, i) => i).sort((a, b) => v2[a] - v2[b]);
  const rankByIndex = new Map<number, number>();
  sortedIndices.forEach((nodeIdx, rank) => rankByIndex.set(nodeIdx, rank));

  const totalVolume = degrees.reduce((sum, d) => sum + d, 0);
  const sweep: SweepStep[] = [];
  const inPrefix = new Set<number>();
  let runningVolS = 0;

  for (let k = 1; k < n; k += 1) {
    const addedIdx = sortedIndices[k - 1];
    inPrefix.add(addedIdx);
    runningVolS += degrees[addedIdx];
    const volSBar = Math.max(1e-9, totalVolume - runningVolS);
    const minVol = Math.max(1e-9, Math.min(runningVolS, volSBar));

    let cutWeight = 0;
    let cutEdgeCount = 0;
    for (const edge of scaledEdges) {
      const i = indexById.get(edge.source)!;
      const j = indexById.get(edge.target)!;
      if (inPrefix.has(i) !== inPrefix.has(j)) {
        cutWeight += edge.effectiveWeight;
        cutEdgeCount += 1;
      }
    }

    const nextIdx = sortedIndices[k];
    const fiedlerThreshold = (v2[addedIdx] + v2[nextIdx]) / 2;
    const conductance = cutWeight / minVol;

    sweep.push({
      k,
      cutNodeId: preset.nodes[addedIdx].id,
      cutNodeLabel: preset.nodes[addedIdx].label,
      fiedlerThreshold,
      cutWeight,
      volS: runningVolS,
      volSBar,
      conductance,
      cutEdgeCount,
    });
  }

  let optimalStep = sweep[0];
  for (const step of sweep) {
    if (step.conductance < optimalStep.conductance) {
      optimalStep = step;
    }
  }

  const optimalCutIndex = optimalStep?.k ?? Math.floor(n / 2);
  const activeCutIndex =
    params.manualCutIndex != null
      ? Math.max(1, Math.min(n - 1, params.manualCutIndex))
      : optimalCutIndex;
  const activeStep = sweep[activeCutIndex - 1] ?? optimalStep;

  const partitionSIndices = new Set(sortedIndices.slice(0, activeCutIndex));

  const computedEdges: ComputedSpectralEdge[] = scaledEdges.map((edge) => {
    const i = indexById.get(edge.source)!;
    const j = indexById.get(edge.target)!;
    const isCutEdge = partitionSIndices.has(i) !== partitionSIndices.has(j);
    return {
      ...edge,
      isCutEdge,
    };
  });

  const cutBoundaryNodeIds = new Set<string>();
  computedEdges.forEach((edge) => {
    if (edge.isCutEdge) {
      cutBoundaryNodeIds.add(edge.source);
      cutBoundaryNodeIds.add(edge.target);
    }
  });

  const computedNodes: ComputedSpectralNode[] = preset.nodes.map((node, i) => ({
    ...node,
    index: i,
    degree: degrees[i],
    fiedlerV2: v2[i],
    spectralV3: v3[i],
    rank: rankByIndex.get(i) ?? i,
    partition: partitionSIndices.has(i) ? "S" : "S_bar",
    isCutBoundaryNode: cutBoundaryNodeIds.has(node.id),
  }));

  const cheegerConstant = optimalStep?.conductance ?? 0;
  const cheegerLowerBound = lambda2 / 2;
  const cheegerUpperBound = Math.sqrt(2 * lambda2);

  return {
    presetId: preset.id,
    nodes: computedNodes,
    edges: computedEdges,
    eigenvalues,
    lambda2,
    cheegerConstant,
    cheegerLowerBound,
    cheegerUpperBound,
    inequalityHolds: cheegerConstant >= cheegerLowerBound - 1e-6 && cheegerConstant <= cheegerUpperBound + 1e-6,
    optimalCutIndex,
    activeCutIndex,
    activeCutConductance: activeStep?.conductance ?? cheegerConstant,
    activeCutWeight: activeStep?.cutWeight ?? 0,
    activeCutEdgeCount: activeStep?.cutEdgeCount ?? 0,
    activeVolS: activeStep?.volS ?? 0,
    activeVolSBar: activeStep?.volSBar ?? 0,
    sweep,
  };
}

export interface CheegerSpectralExportDocument {
  schemaVersion: "1.0.0";
  exportedAt: string;
  methodology: string;
  parameters: {
    presetId: TopologyPresetId;
    presetName: string;
    presetSubtitle: string;
    projectionMode: "force" | "spectral";
    bridgeConductance: number;
    extraBridges: Array<{ source: string; target: string }>;
    manualCutIndex: number | null;
  };
  spectralMetrics: {
    nodeCount: number;
    edgeCount: number;
    eigenvalues: number[];
    lambda2: number;
    cheegerConstant: number;
    cheegerLowerBound: number;
    cheegerUpperBound: number;
    inequalityHolds: boolean;
    optimalCutIndex: number;
    activeCutIndex: number;
    activeCutConductance: number;
    activeCutWeight: number;
    activeCutEdgeCount: number;
    activeVolS: number;
    activeVolSBar: number;
  };
  partitions: {
    partitionSNodeIds: string[];
    partitionSBarNodeIds: string[];
    cutBoundaryNodeIds: string[];
  };
  nodes: Array<{
    id: string;
    label: string;
    district: string;
    cluster: "hot" | "bridge" | "cool";
    surfaceTempC: number;
    canopyPct: number;
    degree: number;
    fiedlerV2: number;
    spectralV3: number;
    rank: number;
    partition: "S" | "S_bar";
    isCutBoundaryNode: boolean;
  }>;
  edges: Array<{
    source: string;
    target: string;
    baseWeight: number;
    effectiveWeight: number;
    isBottleneckBridge: boolean;
    isUserAdded: boolean;
    isCutEdge: boolean;
  }>;
  cheegerSweepCurve: SweepStep[];
  reproducibilityNote: string;
}

function round6(value: number): number {
  return Number(value.toFixed(6));
}

export function buildCheegerSpectralExportPayload(params: {
  analysis: CheegerSpectralAnalysis;
  projectionMode: "force" | "spectral";
  bridgeConductance: number;
  extraBridges: Array<{ source: string; target: string }>;
  manualCutIndex?: number | null;
  exportedAt?: string;
}): CheegerSpectralExportDocument {
  const { analysis } = params;
  const preset = TOPOLOGY_PRESETS.find((item) => item.id === analysis.presetId) ?? TOPOLOGY_PRESETS[0];
  const orderedNodes = [...analysis.nodes].sort((a, b) => a.rank - b.rank);

  return {
    schemaVersion: "1.0.0",
    exportedAt: params.exportedAt ?? new Date().toISOString(),
    methodology:
      "Symmetric normalized Laplacian L_sym = I - D^{-1/2} W D^{-1/2} solved via Jacobi rotations; generalized Fiedler eigenvector v_2 = D^{-1/2} u_2 ordered sweep for conductance phi(S_k) = |partial S_k| / min(vol(S_k), vol(S_k_bar)).",
    parameters: {
      presetId: preset.id,
      presetName: preset.name,
      presetSubtitle: preset.subtitle,
      projectionMode: params.projectionMode,
      bridgeConductance: Number(params.bridgeConductance.toFixed(4)),
      extraBridges: params.extraBridges.map((bridge) => ({ ...bridge })),
      manualCutIndex: params.manualCutIndex ?? null,
    },
    spectralMetrics: {
      nodeCount: analysis.nodes.length,
      edgeCount: analysis.edges.length,
      eigenvalues: analysis.eigenvalues.map(round6),
      lambda2: round6(analysis.lambda2),
      cheegerConstant: round6(analysis.cheegerConstant),
      cheegerLowerBound: round6(analysis.cheegerLowerBound),
      cheegerUpperBound: round6(analysis.cheegerUpperBound),
      inequalityHolds: analysis.inequalityHolds,
      optimalCutIndex: analysis.optimalCutIndex,
      activeCutIndex: analysis.activeCutIndex,
      activeCutConductance: round6(analysis.activeCutConductance),
      activeCutWeight: round6(analysis.activeCutWeight),
      activeCutEdgeCount: analysis.activeCutEdgeCount,
      activeVolS: round6(analysis.activeVolS),
      activeVolSBar: round6(analysis.activeVolSBar),
    },
    partitions: {
      partitionSNodeIds: orderedNodes.filter((n) => n.partition === "S").map((n) => n.id),
      partitionSBarNodeIds: orderedNodes.filter((n) => n.partition === "S_bar").map((n) => n.id),
      cutBoundaryNodeIds: orderedNodes.filter((n) => n.isCutBoundaryNode).map((n) => n.id),
    },
    nodes: orderedNodes.map((node) => ({
      id: node.id,
      label: node.label,
      district: node.district,
      cluster: node.cluster,
      surfaceTempC: node.surfaceTempC,
      canopyPct: node.canopyPct,
      degree: round6(node.degree),
      fiedlerV2: round6(node.fiedlerV2),
      spectralV3: round6(node.spectralV3),
      rank: node.rank,
      partition: node.partition,
      isCutBoundaryNode: node.isCutBoundaryNode,
    })),
    edges: analysis.edges.map((edge) => ({
      source: edge.source,
      target: edge.target,
      baseWeight: round6(edge.weight),
      effectiveWeight: round6(edge.effectiveWeight),
      isBottleneckBridge: Boolean(edge.isBottleneckBridge),
      isUserAdded: Boolean(edge.isUserAdded),
      isCutEdge: edge.isCutEdge,
    })),
    cheegerSweepCurve: analysis.sweep.map((step) => ({
      k: step.k,
      cutNodeId: step.cutNodeId,
      cutNodeLabel: step.cutNodeLabel,
      fiedlerThreshold: round6(step.fiedlerThreshold),
      cutWeight: round6(step.cutWeight),
      volS: round6(step.volS),
      volSBar: round6(step.volSBar),
      conductance: round6(step.conductance),
      cutEdgeCount: step.cutEdgeCount,
    })),
    reproducibilityNote:
      "Deterministic client-side spectral eigendecomposition. Re-run with identical presetId, bridgeConductance, extraBridges, and manualCutIndex to reproduce exact eigenpairs and conductance curve.",
  };
}

export type SpectralBottleneckClusterKey = "heat-core" | "gap-seam" | "cool-sink";

export interface SpectralClusterSummary {
  key: SpectralBottleneckClusterKey;
  label: string;
  shortLabel: string;
  color: string;
  nodeIds: string[];
  count: number;
  meanFiedlerV2: number;
  meanGapMargin: number;
  spectralGapBadge: string;
}

export function classifySpectralBottleneckCluster(
  node: ComputedSpectralNode,
  analysis: CheegerSpectralAnalysis,
): SpectralBottleneckClusterKey {
  const activeStep = analysis.sweep[analysis.activeCutIndex - 1];
  const threshold = activeStep?.fiedlerThreshold ?? 0;
  const v2Values = analysis.nodes.map((n) => n.fiedlerV2);
  const v2Span =
    v2Values.length > 0 ? Math.max(0.05, Math.max(...v2Values) - Math.min(...v2Values)) : 0.2;
  const seamBand = Math.min(v2Span * 0.22, Math.max(0.03, analysis.lambda2 * 0.35));
  const gapMargin = Math.abs(node.fiedlerV2 - threshold);

  if (node.isCutBoundaryNode || node.cluster === "bridge" || gapMargin <= seamBand) {
    return "gap-seam";
  }
  return node.partition === "S" ? "heat-core" : "cool-sink";
}

export function getSpectralClusterSummaries(
  analysis: CheegerSpectralAnalysis,
): SpectralClusterSummary[] {
  const activeStep = analysis.sweep[analysis.activeCutIndex - 1];
  const threshold = activeStep?.fiedlerThreshold ?? 0;

  const defs: Array<{
    key: SpectralBottleneckClusterKey;
    label: string;
    shortLabel: string;
    color: string;
  }> = [
    {
      key: "heat-core",
      label: "Heat Core (S)",
      shortLabel: "Heat Core",
      color: "#dc2626",
    },
    {
      key: "gap-seam",
      label: "Gap Seam (∂S)",
      shortLabel: "Gap Seam",
      color: "#d97706",
    },
    {
      key: "cool-sink",
      label: "Cool Sink (S̄)",
      shortLabel: "Cool Sink",
      color: "#0b625b",
    },
  ];

  return defs.map((def) => {
    const members = analysis.nodes.filter(
      (node) => classifySpectralBottleneckCluster(node, analysis) === def.key,
    );
    const count = members.length;
    const meanFiedlerV2 =
      count > 0 ? members.reduce((sum, n) => sum + n.fiedlerV2, 0) / count : 0;
    const meanGapMargin =
      count > 0
        ? members.reduce((sum, n) => sum + Math.abs(n.fiedlerV2 - threshold), 0) / count
        : 0;
    const spectralGapBadge =
      def.key === "gap-seam"
        ? `|Δv₂| ${meanGapMargin.toFixed(2)}`
        : `v̄₂ ${meanFiedlerV2 >= 0 ? "+" : ""}${meanFiedlerV2.toFixed(2)}`;

    return {
      ...def,
      nodeIds: members.map((n) => n.id),
      count,
      meanFiedlerV2,
      meanGapMargin,
      spectralGapBadge,
    };
  });
}

export interface ThermalFieldPoint {
  x: number;
  y: number;
  surfaceTempC: number;
}

export interface ThermalHeatmapCell {
  col: number;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  tempC: number;
}

export interface ThermalHeatmapField {
  cols: number;
  rows: number;
  minTempC: number;
  maxTempC: number;
  meanTempC: number;
  values: number[];
  cells: ThermalHeatmapCell[];
}

export interface BottleneckThermalSummary {
  maxCutDeltaTempC: number;
  meanCutDeltaTempC: number;
  hotSideMeanTempC: number;
  coolSideMeanTempC: number;
  thermalDivideC: number;
}

export function sampleIdwSurfaceTemp(
  x: number,
  y: number,
  points: ThermalFieldPoint[],
  power = 2.1,
  smoothing = 1100,
): number {
  if (points.length === 0) return 34.0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const pt of points) {
    const dx = x - pt.x;
    const dy = y - pt.y;
    const distSq = dx * dx + dy * dy + smoothing;
    const weight = 1 / Math.pow(distSq, power / 2);
    weightedSum += weight * pt.surfaceTempC;
    totalWeight += weight;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : 34.0;
}

export function buildThermalHeatmapField(params: {
  points: ThermalFieldPoint[];
  bounds: { left: number; top: number; width: number; height: number };
  cols?: number;
  rows?: number;
}): ThermalHeatmapField {
  const cols = params.cols ?? 28;
  const rows = params.rows ?? 18;
  const { left, top, width, height } = params.bounds;
  const cellW = width / cols;
  const cellH = height / rows;

  const values: number[] = [];
  const cells: ThermalHeatmapCell[] = [];
  let minTempC = Infinity;
  let maxTempC = -Infinity;
  let sumTemp = 0;

  for (let row = 0; row < rows; row += 1) {
    const cy = top + (row + 0.5) * cellH;
    for (let col = 0; col < cols; col += 1) {
      const cx = left + (col + 0.5) * cellW;
      const tempC = sampleIdwSurfaceTemp(cx, cy, params.points);
      values.push(tempC);
      cells.push({
        col,
        row,
        x: left + col * cellW,
        y: top + row * cellH,
        width: cellW + 0.6,
        height: cellH + 0.6,
        tempC,
      });
      if (tempC < minTempC) minTempC = tempC;
      if (tempC > maxTempC) maxTempC = tempC;
      sumTemp += tempC;
    }
  }

  return {
    cols,
    rows,
    minTempC: Number.isFinite(minTempC) ? minTempC : 30.0,
    maxTempC: Number.isFinite(maxTempC) ? maxTempC : 41.0,
    meanTempC: values.length > 0 ? sumTemp / values.length : 35.0,
    values,
    cells,
  };
}

export function computeBottleneckThermalSummary(
  analysis: CheegerSpectralAnalysis,
): BottleneckThermalSummary {
  const nodeMap = new Map(analysis.nodes.map((node) => [node.id, node]));
  const cutEdges = analysis.edges.filter((edge) => edge.isCutEdge);

  let maxCutDeltaTempC = 0;
  let sumCutDeltaTempC = 0;
  for (const edge of cutEdges) {
    const s = nodeMap.get(edge.source);
    const t = nodeMap.get(edge.target);
    if (!s || !t) continue;
    const delta = Math.abs(s.surfaceTempC - t.surfaceTempC);
    if (delta > maxCutDeltaTempC) maxCutDeltaTempC = delta;
    sumCutDeltaTempC += delta;
  }

  const hotNodes = analysis.nodes.filter((n) => n.partition === "S");
  const coolNodes = analysis.nodes.filter((n) => n.partition === "S_bar");
  const hotSideMeanTempC =
    hotNodes.length > 0
      ? hotNodes.reduce((sum, n) => sum + n.surfaceTempC, 0) / hotNodes.length
      : 0;
  const coolSideMeanTempC =
    coolNodes.length > 0
      ? coolNodes.reduce((sum, n) => sum + n.surfaceTempC, 0) / coolNodes.length
      : 0;

  return {
    maxCutDeltaTempC,
    meanCutDeltaTempC: cutEdges.length > 0 ? sumCutDeltaTempC / cutEdges.length : 0,
    hotSideMeanTempC,
    coolSideMeanTempC,
    thermalDivideC: hotSideMeanTempC - coolSideMeanTempC,
  };
}



