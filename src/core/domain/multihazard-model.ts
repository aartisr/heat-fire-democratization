import type {
  MobilityEdge,
  RefugeSite,
  MultihazardScenarioInput,
  MultihazardScenarioResult,
} from '../../shared/schemas/multihazard.ts';

type NodePopulation = { nodeId: string; population: number; heatPriority: number; smokeIndex: number; perimeterExposure: number };

const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const seeded = (seed: number) => {
  let state = seed >>> 0;
  return () => { state = (1664525 * state + 1013904223) >>> 0; return state / 4294967296; };
};

function edgeCost(edge: MobilityEdge, input: MultihazardScenarioInput, nodeRisk: Map<string, NodePopulation>): number {
  const speed = edge.observedSpeedMps ?? edge.baselineSpeedMps;
  const trafficCost = input.trafficMultiplier * edge.lengthM / Math.max(0.1, speed);
  const fromRisk = nodeRisk.get(edge.from);
  const toRisk = nodeRisk.get(edge.to);
  const smoke = ((fromRisk?.smokeIndex ?? 0) + (toRisk?.smokeIndex ?? 0)) / 2;
  const fire = ((fromRisk?.perimeterExposure ?? 0) + (toRisk?.perimeterExposure ?? 0)) / 2;
  const windExposure = edge.mode === 'road' ? 0.35 : 0.2;
  return trafficCost * (1 + input.smokePenalty * smoke + input.firePenalty * fire + input.windPenalty * windExposure);
}

function shortestRoute(start: string, targets: Set<string>, edges: MobilityEdge[], input: MultihazardScenarioInput, nodeRisk: Map<string, NodePopulation>): number {
  const distances = new Map<string, number>([[start, 0]]);
  const remaining = new Set<string>([start, ...edges.flatMap((edge) => [edge.from, edge.to])]);
  while (remaining.size) {
    let current: string | undefined;
    let best = Infinity;
    for (const node of remaining) { const value = distances.get(node) ?? Infinity; if (value < best) { best = value; current = node; } }
    if (!current || !Number.isFinite(best)) break;
    remaining.delete(current);
    if (targets.has(current)) return best / 60;
    for (const edge of edges) {
      if (edge.from !== current && edge.to !== current) continue;
      const neighbor = edge.from === current ? edge.to : edge.from;
      const next = best + edgeCost(edge, input, nodeRisk);
      if (next < (distances.get(neighbor) ?? Infinity)) distances.set(neighbor, next);
    }
  }
  return Infinity;
}

export function runMultihazardScenario(
  edges: MobilityEdge[],
  refuges: RefugeSite[],
  population: NodePopulation[],
  input: MultihazardScenarioInput,
): MultihazardScenarioResult {
  const rng = seeded(input.seed);
  const nodeRisk = new Map(population.map((item) => [item.nodeId, item]));
  const scenarioEdges = edges.filter((edge) => !edge.closed && rng() >= input.closureRate);
  const openRefuges = refuges.filter((site) => site.operatingStatus === 'open' && site.acceptsEvacuees);
  const capacity = Math.floor(openRefuges.reduce((sum, site) => sum + site.availableCapacityPeople, 0) * input.shelterCapacityMultiplier);
  const refugeNodes = new Set(openRefuges.map((site) => site.id));
  const routeMinutes: number[] = [];
  let reachablePopulation = 0;
  let totalDemand = 0;
  for (const origin of population) {
    const demand = Math.max(0, Math.round(origin.population * clamp(0.35 + origin.heatPriority * 0.45)));
    totalDemand += demand;
    const minutes = shortestRoute(origin.nodeId, refugeNodes, scenarioEdges, input, nodeRisk);
    if (Number.isFinite(minutes)) { reachablePopulation += demand; routeMinutes.push(minutes); }
  }
  const servedPopulation = Math.min(reachablePopulation, capacity);
  const medianRouteMinutes = routeMinutes.length ? [...routeMinutes].sort((a, b) => a - b)[Math.floor(routeMinutes.length / 2)] : 0;
  const confidence = clamp(1 - (input.closureRate * 0.45 + (input.smokePenalty + input.firePenalty) * 0.03));
  return {
    methodVersion: 'HF-MULTI-1.0',
    truthStatus: 'planning_proxy',
    reachablePopulation: Math.max(0, Math.round(servedPopulation)),
    unmetRefugeDemand: Math.max(0, totalDemand - servedPopulation),
    openRefugeSites: openRefuges.length,
    availableRefugeCapacity: capacity,
    closedOrPenalizedEdges: edges.length - scenarioEdges.length,
    medianRouteMinutes: Number(medianRouteMinutes.toFixed(1)),
    routeConfidence: Number(confidence.toFixed(2)),
    limitations: [
      'This first-pass engine uses synthetic or caller-provided node risks and a simplified network.',
      'It is not an evacuation route recommendation or emergency operating picture.',
      'Traffic, smoke, wind, fire, and capacity effects are planning penalties until validated with authoritative feeds.',
    ],
  };
}
