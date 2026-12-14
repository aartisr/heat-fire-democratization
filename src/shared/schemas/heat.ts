import { z } from 'zod';

/**
 * City IDs are data identifiers, not a source-code enum. A valid city is
 * resolved against the repository/catalog at the boundary where it is used.
 * This keeps onboarding additive: a new city does not require a schema edit.
 */
export const CityIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'City ID must be kebab-case');
export type CityId = z.infer<typeof CityIdSchema>;

export const EquityPriorityTierSchema = z.enum([
  'critical',
  'elevated',
  'moderate',
  'nominal',
]);
export type EquityPriorityTier = z.infer<typeof EquityPriorityTierSchema>;

export const CityBoundarySchema = z.object({
  geometry: z.union([
    z.object({
      type: z.literal('Polygon'),
      coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1),
    }),
    z.object({
      type: z.literal('MultiPolygon'),
      coordinates: z.array(z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1)).min(1),
    }),
  ]),
  sourceLabel: z.string().min(1),
});
export type CityBoundary = z.infer<typeof CityBoundarySchema>;

export const CityProfileSchema = z.object({
  id: CityIdSchema,
  name: z.string(),
  state: z.string(),
  regionLabel: z.string(),
  center: z.tuple([z.number(), z.number()]),
  zoom: z.number(),
  pitch: z.number(),
  bearing: z.number(),
  baselineMeanTempC: z.number(),
  targetCanopyPct: z.number(),
  equityPriorityThreshold: z.number(),
  boundary: CityBoundarySchema.optional(),
});
export type CityProfile = z.infer<typeof CityProfileSchema>;

export const WildfireEventSchema = z.object({
  id: z.string(),
  cityId: CityIdSchema,
  name: z.string(),
  lng: z.number(),
  lat: z.number(),
  acres: z.number().nonnegative(),
  containmentPct: z.number().min(0).max(100),
  status: z.enum(['active', 'contained', 'monitoring']),
  startedAt: z.string(),
  sourceLabel: z.string(),
  confidenceLabel: z.string(),
});
export type WildfireEvent = z.infer<typeof WildfireEventSchema>;

export const NeighborhoodTractSchema = z.object({
  id: z.string(),
  cityId: CityIdSchema,
  name: z.string(),
  district: z.string(),
  fipsCode: z.string(),
  centroid: z.tuple([z.number(), z.number()]),
  polygon: z.array(z.array(z.tuple([z.number(), z.number()]))),
  landSurfaceTempC: z.number(),
  ambientDeltaC: z.number(),
  treeCanopyPct: z.number(),
  imperviousSurfacePct: z.number(),
  coolRoofPct: z.number(),
  medianIncomeUsd: z.number(),
  population: z.number().int(),
  elderlyPct: z.number(),
  asthmaRatePer1k: z.number(),
  coolingCenterCount: z.number().int(),
  heatVulnerabilityIndex: z.number(),
  equityPriorityTier: EquityPriorityTierSchema,
});
export type NeighborhoodTract = z.infer<typeof NeighborhoodTractSchema>;

export const SensorTypeSchema = z.enum(['community_iot', 'municipal_station']);
export type SensorType = z.infer<typeof SensorTypeSchema>;

export const SensorStatusSchema = z.enum(['active', 'maintenance']);
export type SensorStatus = z.infer<typeof SensorStatusSchema>;

export const SensorNodeSchema = z.object({
  id: z.string(),
  cityId: CityIdSchema,
  tractId: z.string(),
  label: z.string().min(2).max(80),
  sensorType: SensorTypeSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  currentTempC: z.number().min(-20).max(65),
  humidityPct: z.number().min(0).max(100),
  status: SensorStatusSchema,
  installedBy: z.string().min(2).max(80),
  lastReadingAt: z.string(),
});
export type SensorNode = z.infer<typeof SensorNodeSchema>;

export const CreateSensorInputSchema = z.object({
  cityId: CityIdSchema,
  tractId: z.string().min(1),
  label: z.string().trim().min(3, 'Label must be at least 3 characters').max(80),
  sensorType: SensorTypeSchema,
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  currentTempC: z.number().min(0).max(60),
  humidityPct: z.number().min(5).max(100),
  installedBy: z.string().trim().min(2, 'Organization or steward name required').max(80),
});
export type CreateSensorInput = z.infer<typeof CreateSensorInputSchema>;

export const ReportSeveritySchema = z.enum(['moderate', 'high', 'extreme']);
export type ReportSeverity = z.infer<typeof ReportSeveritySchema>;

export const SurfaceContextSchema = z.enum([
  'asphalt',
  'transit_stop',
  'apartment_no_ac',
  'park_deficit',
]);
export type SurfaceContext = z.infer<typeof SurfaceContextSchema>;

export const ReporterRoleSchema = z.enum([
  'resident',
  'community_org',
  'researcher',
]);
export type ReporterRole = z.infer<typeof ReporterRoleSchema>;

export const CitizenReportSchema = z.object({
  id: z.string(),
  cityId: CityIdSchema,
  tractId: z.string(),
  neighborhood: z.string(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  severity: ReportSeveritySchema,
  surfaceContext: SurfaceContextSchema,
  ambientEstimateC: z.number().min(15).max(60),
  description: z.string().min(5).max(500),
  reporterRole: ReporterRoleSchema,
  reportedAt: z.string(),
});
export type CitizenReport = z.infer<typeof CitizenReportSchema>;

export const CreateReportInputSchema = z.object({
  cityId: CityIdSchema,
  tractId: z.string().min(1),
  neighborhood: z.string().trim().min(2).max(80),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  severity: ReportSeveritySchema,
  surfaceContext: SurfaceContextSchema,
  ambientEstimateC: z.number().min(20).max(58),
  description: z
    .string()
    .trim()
    .min(10, 'Please add at least 10 characters describing heat conditions')
    .max(500),
  reporterRole: ReporterRoleSchema,
});
export type CreateReportInput = z.infer<typeof CreateReportInputSchema>;

export const SimulationInputSchema = z.object({
  cityId: CityIdSchema,
  tractId: z.string().nullable(),
  canopyIncreasePct: z.number().min(0).max(30),
  coolRoofAdoptionPct: z.number().min(0).max(80),
  reflectivePavementPct: z.number().min(0).max(60),
  newCoolingCenters: z.number().int().min(0).max(15),
});
export type SimulationInput = z.infer<typeof SimulationInputSchema>;

export const SimulationBreakdownSchema = z.object({
  canopyCoolingC: z.number(),
  coolRoofCoolingC: z.number(),
  reflectivePavementCoolingC: z.number(),
  coolingCenterHviDrop: z.number(),
});

export const TractSimulationPreviewSchema = z.object({
  tractId: z.string(),
  name: z.string(),
  baselineTempC: z.number(),
  projectedTempC: z.number(),
  tempDropC: z.number(),
  baselineHvi: z.number(),
  projectedHvi: z.number(),
});
export type TractSimulationPreview = z.infer<
  typeof TractSimulationPreviewSchema
>;

export const SimulationResultSchema = z.object({
  cityId: CityIdSchema,
  tractId: z.string().nullable(),
  scopeLabel: z.string(),
  baselineTempC: z.number(),
  projectedTempC: z.number(),
  projectedTempDropC: z.number(),
  baselineHvi: z.number(),
  projectedHvi: z.number(),
  hviReductionPoints: z.number(),
  residentsProtected: z.number().int(),
  vulnerableResidentsReached: z.number().int(),
  estimatedCostUsd: z.number(),
  annualEnergySavingsMwh: z.number(),
  costPerResidentUsd: z.number(),
  paybackYears: z.number(),
  resilience: z.object({
    methodVersion: z.string(),
    truthStatus: z.enum(['derived', 'planning_proxy']),
    thermalNormalization: z.object({ minC: z.number(), maxC: z.number(), method: z.string() }),
    algebraicConnectivity: z.number(),
    bottleneckConductance: z.number(),
    bottleneckTractIds: z.array(z.string()),
    meanCoolingAccess: z.number(),
    priorityScore: z.number(),
    sinkCount: z.number().int(),
    percolation: z.array(z.object({ retentionProbability: z.number(), reachableShare: z.number() })),
    sinkReliability: z.number(),
    sinkReliabilityInterval: z.tuple([z.number(), z.number()]),
    uncertainty: z.object({ trials: z.number().int(), seed: z.number().int(), intervalMethod: z.string() }),
    limitations: z.array(z.string()),
  }),
  breakdown: SimulationBreakdownSchema,
  affectedTracts: z.array(TractSimulationPreviewSchema),
});
export type SimulationResult = z.infer<typeof SimulationResultSchema>;

export const ThermalHotspotPointSchema = z.object({
  tractId: z.string(),
  name: z.string(),
  lng: z.number(),
  lat: z.number(),
  surfaceTempC: z.number(),
  heatVulnerabilityIndex: z.number(),
  intensityWeight: z.number(),
});
export type ThermalHotspotPoint = z.infer<typeof ThermalHotspotPointSchema>;

export const CityAnalyticsSummarySchema = z.object({
  cityId: CityIdSchema,
  tractCount: z.number().int(),
  totalPopulation: z.number().int(),
  meanSurfaceTempC: z.number(),
  maxSurfaceTempC: z.number(),
  minSurfaceTempC: z.number(),
  meanCanopyPct: z.number(),
  criticalTractCount: z.number().int(),
  elevatedTractCount: z.number().int(),
  activeSensorCount: z.number().int(),
  citizenReportCount: z.number().int(),
  incomeTempCorrelation: z.number(),
  thermalHotspots: z.array(ThermalHotspotPointSchema),
});
export type CityAnalyticsSummary = z.infer<typeof CityAnalyticsSummarySchema>;

export const PluginDescriptorSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['thermal', 'canopy', 'demographics', 'sensors', 'community']),
  cadence: z.string(),
  attribution: z.string(),
  recordCount: z.number().int(),
});
export type PluginDescriptor = z.infer<typeof PluginDescriptorSchema>;

export const TractFilterQuerySchema = z.object({
  tier: EquityPriorityTierSchema.optional(),
  search: z.string().trim().max(80).optional(),
});
export type TractFilterQuery = z.infer<typeof TractFilterQuerySchema>;

export const CivicCartographyFeatureSchema = z.object({
  kind: z.enum(['water', 'park', 'corridor']),
  name: z.string(),
  coordinates: z.array(z.array(z.tuple([z.number(), z.number()]))),
});
export type CivicCartographyFeature = z.infer<typeof CivicCartographyFeatureSchema>;
