import type {
  FirePerimeter,
  HazardLayer,
  MobilityEdge,
  RefugeSite,
  SmokeCell,
  WindObservation,
} from '../schemas/multihazard.ts';

const observedAt = '2026-12-07T12:00:00.000Z';

export const SYNTHETIC_MULTIHAZARD_LAYER: HazardLayer = {
  id: 'fixture-phoenix-multihazard',
  cityId: 'phoenix',
  hazard: 'smoke',
  sourceLabel: 'Deterministic demonstration fixture',
  observedAt,
  validUntil: '2026-12-07T18:00:00.000Z',
  units: 'normalized planning index',
  truthStatus: 'synthetic_fixture',
  confidence: 1,
  qualityFlags: ['not-live', 'not-for-emergency-use'],
  isSynthetic: true,
};

export const SYNTHETIC_WIND: WindObservation = {
  lat: 33.45,
  lng: -112.07,
  observedAt,
  speedMps: 6.2,
  directionDegFrom: 240,
  gustMps: 9.1,
  confidence: 1,
};

export const SYNTHETIC_SMOKE_CELLS: SmokeCell[] = [
  { cellId: 'fixture-smoke-west', observedAt, smokeIndex: 0.62, sourceKind: 'derived', confidence: 1 },
  { cellId: 'fixture-smoke-central', observedAt, smokeIndex: 0.38, sourceKind: 'derived', confidence: 1 },
  { cellId: 'fixture-smoke-east', observedAt, smokeIndex: 0.18, sourceKind: 'derived', confidence: 1 },
];

export const SYNTHETIC_FIRE_PERIMETERS: FirePerimeter[] = [
  {
    id: 'fixture-fire-west',
    observedAt,
    status: 'scenario',
    polygon: [[-112.20, 33.40], [-112.12, 33.40], [-112.12, 33.48], [-112.20, 33.48]],
    confidence: 1,
    sourceLabel: 'Deterministic demonstration fixture',
  },
];

export const SYNTHETIC_MOBILITY_EDGES: MobilityEdge[] = [
  { id: 'fixture-road-west-central', from: 'west', to: 'central', mode: 'road', lengthM: 4200, baselineSpeedMps: 13.4, observedSpeedMps: 8.2, closed: false, accessibilityFlags: [] },
  { id: 'fixture-road-central-east', from: 'central', to: 'east', mode: 'road', lengthM: 5100, baselineSpeedMps: 13.4, observedSpeedMps: 10.1, closed: false, accessibilityFlags: [] },
  { id: 'fixture-road-north-south', from: 'north', to: 'central', mode: 'road', lengthM: 2800, baselineSpeedMps: 11.2, observedSpeedMps: 7.5, closed: false, accessibilityFlags: [] },
  { id: 'fixture-sidewalk-central-refuge', from: 'central', to: 'refuge-central', mode: 'sidewalk', lengthM: 1100, baselineSpeedMps: 1.2, closed: false, accessibilityFlags: ['step-free'] },
];

export const SYNTHETIC_REFUGE_SITES: RefugeSite[] = [
  { id: 'refuge-central', name: 'Central Civic Cooling Hub', kind: 'cooling_center', lat: 33.45, lng: -112.07, capacityPeople: 1200, availableCapacityPeople: 720, operatingStatus: 'open', acceptsEvacuees: true, observedAt, sourceLabel: 'Deterministic demonstration fixture' },
  { id: 'refuge-east', name: 'East Neighborhood Shelter', kind: 'shelter', lat: 33.46, lng: -111.98, capacityPeople: 800, availableCapacityPeople: 500, operatingStatus: 'open', acceptsEvacuees: true, observedAt, sourceLabel: 'Deterministic demonstration fixture' },
];

export const SYNTHETIC_MULTIHAZARD_BUNDLE = {
  cityId: 'phoenix' as const,
  layers: [SYNTHETIC_MULTIHAZARD_LAYER],
  wind: [SYNTHETIC_WIND],
  smoke: SYNTHETIC_SMOKE_CELLS,
  firePerimeters: SYNTHETIC_FIRE_PERIMETERS,
  mobility: SYNTHETIC_MOBILITY_EDGES,
  refugeSites: SYNTHETIC_REFUGE_SITES,
};
