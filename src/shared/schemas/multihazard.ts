import { z } from 'zod';
import { CityIdSchema } from './heat.ts';

export const TruthStatusSchema = z.enum([
  'observed',
  'forecast',
  'modeled',
  'derived',
  'planning_proxy',
  'synthetic_fixture',
  'unavailable',
]);
export type TruthStatus = z.infer<typeof TruthStatusSchema>;

export const HazardKindSchema = z.enum([
  'wind',
  'smoke',
  'fuel',
  'fire_perimeter',
  'traffic',
]);
export type HazardKind = z.infer<typeof HazardKindSchema>;

export const HazardLayerSchema = z.object({
  id: z.string().min(1),
  cityId: CityIdSchema,
  hazard: HazardKindSchema,
  sourceLabel: z.string().min(1),
  observedAt: z.string().datetime(),
  validUntil: z.string().datetime().optional(),
  units: z.string().min(1),
  truthStatus: TruthStatusSchema,
  confidence: z.number().min(0).max(1),
  qualityFlags: z.array(z.string()),
  isSynthetic: z.boolean(),
});
export type HazardLayer = z.infer<typeof HazardLayerSchema>;

export const WindObservationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  observedAt: z.string().datetime(),
  speedMps: z.number().nonnegative(),
  directionDegFrom: z.number().min(0).lt(360),
  gustMps: z.number().nonnegative().optional(),
  confidence: z.number().min(0).max(1),
});
export type WindObservation = z.infer<typeof WindObservationSchema>;

export const SmokeCellSchema = z.object({
  cellId: z.string().min(1),
  observedAt: z.string().datetime(),
  pm25UgM3: z.number().nonnegative().optional(),
  smokeIndex: z.number().min(0).max(1).optional(),
  sourceKind: z.enum(['sensor', 'forecast', 'satellite', 'derived']),
  confidence: z.number().min(0).max(1),
});
export type SmokeCell = z.infer<typeof SmokeCellSchema>;

export const FirePerimeterSchema = z.object({
  id: z.string().min(1),
  observedAt: z.string().datetime(),
  status: z.enum(['active', 'contained', 'historic', 'scenario']),
  polygon: z.array(z.tuple([z.number(), z.number()])).min(3),
  confidence: z.number().min(0).max(1),
  sourceLabel: z.string().min(1),
});
export type FirePerimeter = z.infer<typeof FirePerimeterSchema>;

export const MobilityEdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  mode: z.enum(['road', 'sidewalk', 'trail', 'transit']),
  lengthM: z.number().positive(),
  baselineSpeedMps: z.number().positive(),
  observedSpeedMps: z.number().positive().optional(),
  closed: z.boolean(),
  accessibilityFlags: z.array(z.string()),
});
export type MobilityEdge = z.infer<typeof MobilityEdgeSchema>;

export const RefugeSiteSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['cooling_center', 'shelter', 'hospital', 'community_site']),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  capacityPeople: z.number().int().nonnegative(),
  availableCapacityPeople: z.number().int().nonnegative(),
  operatingStatus: z.enum(['open', 'scheduled', 'closed', 'unknown']),
  acceptsEvacuees: z.boolean(),
  observedAt: z.string().datetime(),
  sourceLabel: z.string().min(1),
});
export type RefugeSite = z.infer<typeof RefugeSiteSchema>;

export const MultihazardBundleSchema = z.object({
  cityId: CityIdSchema,
  layers: z.array(HazardLayerSchema),
  wind: z.array(WindObservationSchema),
  smoke: z.array(SmokeCellSchema),
  firePerimeters: z.array(FirePerimeterSchema),
  mobility: z.array(MobilityEdgeSchema),
  refugeSites: z.array(RefugeSiteSchema),
});
export type MultihazardBundle = z.infer<typeof MultihazardBundleSchema>;

export const MultihazardSourceStatusSchema = z.object({
  id: z.string(),
  label: z.string(),
  category: z.enum(['smoke', 'wind', 'fire', 'mobility', 'refuge']),
  status: z.enum(['connected', 'configured', 'missing', 'stale', 'synthetic']),
  truthStatus: TruthStatusSchema,
  sourceUrl: z.string().url().optional(),
  updatedAt: z.string().datetime().optional(),
  owner: z.string().min(1),
  freshness: z.object({
    cadence: z.string().min(1),
    maxAgeMinutes: z.number().nonnegative().optional(),
  }),
  qualityChecks: z.array(z.string().min(1)),
  failureMode: z.string().min(1),
  license: z.string().min(1),
  operationalApproval: z.object({
    approved: z.boolean(),
    reviewer: z.string().min(1),
    scope: z.string().min(1),
    reviewedAt: z.string().datetime().optional(),
  }),
  detail: z.string(),
});
export type MultihazardSourceStatus = z.infer<typeof MultihazardSourceStatusSchema>;

export const MultihazardReadinessSchema = z.object({
  status: z.enum(['ready', 'partial', 'blocked']),
  capability: z.object({
    screening: z.boolean(),
    routeComparison: z.boolean(),
    operationalUse: z.boolean(),
  }),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  checkedAt: z.string().datetime(),
});
export type MultihazardReadiness = z.infer<typeof MultihazardReadinessSchema>;

export const MultihazardScenarioInputSchema = z.object({
  cityId: CityIdSchema,
  smokePenalty: z.number().min(0).max(4),
  windPenalty: z.number().min(0).max(4),
  firePenalty: z.number().min(0).max(8),
  trafficMultiplier: z.number().min(0.25).max(4),
  closureRate: z.number().min(0).max(1),
  shelterCapacityMultiplier: z.number().min(0).max(1),
  seed: z.number().int().nonnegative(),
});
export type MultihazardScenarioInput = z.infer<typeof MultihazardScenarioInputSchema>;

export const MultihazardScenarioResultSchema = z.object({
  methodVersion: z.string(),
  truthStatus: TruthStatusSchema,
  reachablePopulation: z.number().int().nonnegative(),
  unmetRefugeDemand: z.number().int().nonnegative(),
  openRefugeSites: z.number().int().nonnegative(),
  availableRefugeCapacity: z.number().int().nonnegative(),
  closedOrPenalizedEdges: z.number().int().nonnegative(),
  medianRouteMinutes: z.number().nonnegative(),
  routeConfidence: z.number().min(0).max(1),
  limitations: z.array(z.string()),
});
export type MultihazardScenarioResult = z.infer<typeof MultihazardScenarioResultSchema>;
