export type PlanningMode = "best_under_budget" | "evidence_first" | "benchmark_share" | "whole_city_benchmark";

export type CityProfile = {
  id: string;
  name: string;
  region: string;
  population: string;
  status: "Ready" | "Validated review" | "Needs boundary" | "Research";
  /** Canonical package readiness from data/city_catalog.json. */
  bundled: boolean;
  releaseStage?: "bundled" | "validated_review" | "thermal_only" | "upload_first";
  reviewCandidateAvailable?: boolean;
  boundaryAvailable?: boolean;
  baselineTempC: number | null;
  canopyCoverage: string;
  planningCostMultiplier: number;
  description: string;
  onboarding?: CityOnboardingConfig | null;
  expectedBounds?: [number, number, number, number] | null;
};

export type JurisdictionOption = {
  id: string;
  type: string;
  label: string;
  description: string;
};

export type CityOnboardingConfig = {
  jurisdictionRequired?: boolean;
  scopeNotice?: string;
  jurisdictionOptions?: JurisdictionOption[];
};

export type AddressAdviceLayer = {
  label: string;
  status: "available" | "limited" | "unavailable";
  detail: string;
  sourceName: string;
  provider: string;
  resolutionM: number | null;
  artifactUrl: string | null;
};

export type AddressAdviceContext = {
  cityId: string;
  cityName: string;
  status: "available" | "limited" | "unavailable";
  coverage: string;
  analysisScale: string;
  spectralStatus: "available" | "not_available";
  spectralDetail: string;
  layers: AddressAdviceLayer[];
  limits: string[];
  generatedAt: string;
};

export type ScenarioRecord = {
  id: string;
  label: string;
  cityId: string;
  planningMode: PlanningMode;
  budgetUsd: number;
  estimatedCostUsd: number | null;
  heatReductionC: number | null;
  equityScore: number | null;
  confidence: number | null;
  summary: string;
  recommendedActions: ScenarioAction[];
  allocationSummary: ScenarioAllocationSummary;
  evidenceSummary: ScenarioEvidenceSummary;
  benchmarkSummary: ScenarioBenchmarkSummary;
  exhaustiveEstimateSummary: ScenarioExhaustiveEstimateSummary;
};

export type ScenarioAction = {
  interventionId: string;
  name: string;
  category: string;
  measurementUnit?: string | null;
  costStatus: "verified_unit_cost" | "ranking_only" | "benchmark_only" | "seed_public_estimate";
  priorityRank: number | null;
  targetQuantity?: number | null;
  unitCostUsd?: number | null;
  estimatedProgramCostUsd?: number | null;
  allocatedBudgetUsd: number | null;
  allocationBasis: string;
  rationale: string;
  rankingScore?: number | null;
  rankingMethod?: string;
  evidenceBasis?: string;
  uncertaintyLevel?: string;
};

export type ScenarioAllocationSummary = {
  totalAllocatedBudgetUsd: number;
  unallocatedBudgetUsd: number;
  allocationCoveragePct: number;
  allocationMethod: string;
};

export type ScenarioEvidenceSummary = {
  verifiedUnitCostCount: number;
  rankingOnlyCount: number;
  benchmarkOnlyCount: number;
  readinessLabel: string;
  explanation: string;
  recommendationStatus?: "evidence_anchored_planning_proxy" | "review_required" | "not_releasable" | "benchmark_only";
  evidenceScope?: "coverage_constrained_review" | "full_study" | "thermal_only" | "upload_first";
  truthStatus?: string;
  limitations?: string[];
  plainLanguage?: string;
};

export type ScenarioBenchmarkSummary = {
  wholeCityBenchmarkUsd: number | null;
  budgetGapUsd: number | null;
  budgetCoveragePct: number | null;
  benchmarkLabel: string;
  explanation: string;
};

export type ScenarioExhaustiveEstimateSummary = {
  available: boolean;
  estimatedCostUsd: number | null;
  fundedCostUsd: number;
  remainingGapUsd: number | null;
  coveragePct: number | null;
  costableActions: number;
  methodology: string;
};

export type CostSource = {
  id: string;
  name: string;
  category: string;
  estimatedCostUsd: number | null;
  summary: string;
  evidenceUrl: string;
  sourceNote: string;
};

export type InterventionRecord = {
  id: string;
  name: string;
  category: string;
  measurementUnit: string;
  unitCostUsd: number | null;
  targetQuantity?: number | null;
  costStatus: "verified_unit_cost" | "ranking_only" | "benchmark_only";
  priorityRank: number | null;
  summary: string;
  evidenceUrl: string;
  sourceNote: string;
};

export type RunRecord = {
  id: string;
  cityId: string;
  scenario: string;
  queueJobId?: string | null;
  status: "queued" | "running" | "succeeded" | "failed";
  progress: number;
  updatedAt: string;
  outputs: string[];
  summary: string;
  outputArtifactIds: string[];
  logs: string[];
};

export type RunDetail = RunRecord & {
  cityName: string | null;
  createdAt: string | null;
  notes: string[];
};

export type WorkspaceMembership = {
  id: string;
  role: "viewer" | "editor" | "admin";
};

export type AuthSession = {
  userId: string;
  displayName: string;
  authEnforced: boolean;
  activeWorkspaceId: string;
  memberships: WorkspaceMembership[];
};

export type PlanningReadinessCheck = {
  id: string;
  label: string;
  status: "ready" | "partial" | "missing";
  detail: string;
};

export type PlanningReadiness = {
  cityId: string;
  cityName: string;
  bundled: boolean;
  readinessLabel: string;
  narrative: string;
  checks: PlanningReadinessCheck[];
};

export type PlannerValidation = {
  cityId: string;
  cityName: string;
  valid: boolean;
  errors: string[];
  warnings: string[];
  checks: PlanningReadinessCheck[];
};

export type TrustProtocolStep = {
  id: string;
  title: string;
  status: "ready" | "partial" | "missing";
  detail: string;
};

export type TrustManifestEntry = {
  label: string;
  path: string;
  exists: boolean;
  sha256: string | null;
  sizeBytes: number | null;
  note: string;
};

export type TrustAudit = {
  cityId: string;
  cityName: string;
  generatedAt: string;
  summary: string;
  benchmarkProtocol: TrustProtocolStep[];
  reproducibilityManifest: TrustManifestEntry[];
  provenanceAudit: TrustProtocolStep[];
  notes: string[];
};

export type BenchmarkSuiteCase = {
  id: string;
  label: string;
  budgetUsd: number;
  planningMode: PlanningMode;
  actionCount: number;
  confidence: number | null;
  allocationCoveragePct: number;
  benchmarkLabel: string;
  exhaustiveAvailable: boolean;
  summary: string;
  sourceNote: string;
};

export type BenchmarkSuite = {
  cityId: string;
  cityName: string;
  generatedAt: string;
  headline: string;
  cases: BenchmarkSuiteCase[];
  notes: string[];
};

export type CityDataRegistration = {
  cityId: string;
  thermalInputsRegistered: boolean;
  artifactBundleRegistered: boolean;
  bottleneckOverlayRegistered: boolean;
  coolingOverlayRegistered: boolean;
  thermalInputsPath: string | null;
  artifactBundlePath: string | null;
  bottleneckOverlayPath: string | null;
  coolingOverlayPath: string | null;
  verifiedPaths: Record<string, boolean>;
  contentValid: Record<string, boolean>;
  contentLabels: Record<string, string>;
};

export type CityDataUploadRole = "thermalInputs" | "artifactBundle" | "bottleneckOverlay" | "coolingOverlay";

export type CityDataUploadResult = {
  cityId: string;
  role: CityDataUploadRole;
  fileName: string;
  path: string;
  valid: boolean;
};

export type StarterScenario = {
  key: string;
  label: string;
  budgetUsd: number;
  description: string;
};

export type StudyCard = {
  eyebrow: string;
  title: string;
  description: string;
};

export type CityExperience = {
  cityId: string;
  cityName: string;
  bundled: boolean;
  summary: string;
  readinessLabel: string;
  defaultRunScenario: string;
  defaultPackageId: string | null;
  studyGuideArtifactId: string | null;
  exportArtifactIds: string[];
  runSeedArtifactIds: string[];
  starterScenarios: StarterScenario[];
  studyCards: StudyCard[];
  spectralAvailable: boolean;
  reviewCandidateAvailable?: boolean;
  availablePackageIds: string[];
};

export type BundledPackage = {
  id: string;
  city_id: string;
  name: string;
  audience: string;
  summary: string;
  artifactIds: string[];
  studyGuideArtifactId: string | null;
  boundaryArtifactId: string | null;
  bottleneckArtifactId: string | null;
  coolingArtifactId: string | null;
};

export type PackageValidation = {
  packageId: string;
  cityId: string | null;
  valid: boolean;
  errors: string[];
  warnings: string[];
  checks: PlanningReadinessCheck[];
};

export type ArtifactRecord = {
  id: string;
  name: string;
  kind: string;
  description: string;
  downloadUrl: string;
  preview: string;
  previewGeometry: Point[][];
};

export type RobustnessLab = {
  title: string;
  summary: string;
  pValues: number[];
  baselinePercolation: number[];
  interventionPercolation: number[];
  lambda2Baseline: number;
  lambda2Intervention: number;
  phiBaseline: number;
  phiIntervention: number;
  reliabilityBaseline: number;
  reliabilityIntervention: number;
  notes: string[];
  reference: RobustnessReference;
};

export type RobustnessReference = {
  label: string;
  source: string;
  provider: string;
  resolutionM: number;
  rasterShape: number[];
  graphNodes: number;
  graphEdges: number;
  inferredCoolingSinks: number;
  scope: string;
  limitations: string;
};

export type RobustnessLabExperiment = {
  edgeRetention: number;
  trials: number;
  redundantLinks: number;
};

export type CityOnboardingInput = {
  cityId: string | null;
  name: string;
  region: string;
  population: string;
  boundarySource: "upload" | "catalog";
  boundaryPath: string;
  boundaryFileName: string | null;
  boundaryGeojsonText: string | null;
  notes: string;
  jurisdictionId: string | null;
  jurisdictionType: string | null;
};

export type CityOnboardingResult = {
  city: CityProfile;
  boundary_path: string | null;
  boundary_available: boolean;
};

export type CityOnboardingCheck = {
  id: string;
  status: "ready" | "missing" | "partial" | "blocked" | "review_required" | "waiting" | "prepared";
  detail: string;
};

export type CityActivationMilestone = {
  id: "workspace" | "scope-and-boundary" | "thermal-evidence" | "full-study-release";
  label: string;
  status: "ready" | "waiting" | "background" | "review_required";
  targetMinutes: number | null;
  detail: string;
};

export type CityActivationSla = {
  contractVersion: 1;
  targetMinutes: 30;
  scope: "interactive_city_workspace";
  status: "activated" | "waiting_for_scope_or_boundary";
  achieved: boolean;
  milestones: CityActivationMilestone[];
  excludedFromSla: string[];
  promise: string;
};

export type CityCandidateEvidence = {
  id: string;
  label: string;
  status: "review_required";
  detail: string;
  path?: string;
  artifacts?: string[];
};

export type CityOnboardingContract = {
  cityId: string;
  cityName: string;
  status: "ready" | "upload_first" | "blocked";
  ready: boolean;
  bundled: boolean;
  contractVersion: 1;
  releaseStage: "bundled" | "validated_review" | "thermal_only" | "upload_first" | "blocked";
  readinessLabel: string;
  evidenceScope: "coverage_constrained_review" | "candidate_review" | "full_study" | "thermal_only" | "upload_first";
  activationSla: CityActivationSla;
  capabilities: {
    catalog: boolean;
    boundary: boolean;
    spectral: boolean;
    actionReadiness: boolean;
    thermal: boolean;
  };
  candidateEvidence: CityCandidateEvidence[];
  checks: CityOnboardingCheck[];
  errors: string[];
  warnings: string[];
  nextSteps: string[];
};

export type Point = {
  x: number;
  y: number;
};

export type CityMapLegendItem = {
  label: string;
  color: string;
  description: string;
};

export type CityMapDistrict = {
  id: string;
  name: string;
  description: string;
  score: number;
  scoreClass: string;
  points: Point[];
};

export type CityMapOverlay = {
  id: string;
  label: string;
  score: number;
  scoreClass: string;
  points: Point[];
  properties?: Record<string, unknown>;
};

export type GeoJsonGeometry = {
  type: string;
  coordinates?: unknown;
};

export type GeoJsonFeature = {
  type: "Feature";
  id?: string | number;
  geometry: GeoJsonGeometry | null;
  properties?: Record<string, unknown> | null;
};

export type GeoJsonFeatureCollection = {
  type: "FeatureCollection";
  features: GeoJsonFeature[];
};

export type CityMapBounds = {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
};

export type CityThermalSource = {
  id: string;
  label: string;
  sourceName: string;
  provider: string;
  sensor: string;
  resolutionM: number;
  meanTempC: number;
  stdTempC: number;
  minTempC: number;
  maxTempC: number;
  thresholdTempC: number;
  corridorQuantile: number;
  truthStatus: TruthStatus;
  filePath: string | null;
  metadataPath: string | null;
  sceneId: string | null;
  capturedAt: string | null;
  publishedAt: string | null;
  adapterKind: string | null;
  granuleConceptId: string | null;
  sceneBrowseUrl: string | null;
  sceneDataUrl: string | null;
  sceneMetadataUrl: string | null;
  bounds: CityMapBounds;
  surfaceGeojson: GeoJsonFeatureCollection;
  corridorGeojson: GeoJsonFeatureCollection;
  modeledCellCount?: number;
  observedCellCount?: number;
  validationRmseC?: number | null;
  promotionException?: string | null;
};

export type CityLiveThermalAdapter = {
  status: "unavailable" | "planned" | "configured" | "refreshing" | "backup" | "error";
  headline: string;
  detail: string;
  providerTargets: string[];
  lastUpdated: string | null;
  lastAttemptedAt: string | null;
  latestSceneCapturedAt: string | null;
  latestSourceLabel: string | null;
  activeSourceCount: number;
  autoRefreshEnabled: boolean;
  autoRefreshAvailable: boolean;
  refreshIntervalSec: number | null;
  usingBackupData: boolean;
  backupAvailable: boolean;
};

export type TruthStatus = "observed" | "derived" | "derived_candidate" | "observed_derived_candidate" | "observed_plus_modeled" | "estimated" | "illustrative" | "synthetic_fixture";

export type CityMapLayerProvenance = {
  id: string;
  label: string;
  truthStatus: TruthStatus;
  sourceType: string;
  filePath: string | null;
  method: string;
  primaryFields: string[];
  scoreStatus?: "ranked" | "flagged_not_ranked" | "unavailable";
  distinctScoreCount?: number;
  detail?: string;
  limitations: string[];
};

export type CityMapHighlight = {
  title: string;
  value: number;
  valueLabel?: string;
  description: string;
};

export type CityMapTruthMode = {
  headline: string;
  interpretationStatus: TruthStatus;
  methodology: string;
  caution: string;
  notes: string[];
};

export type AdvancedMapLayer = {
  id: string;
  family: string;
  display_label: string;
  truth_status: TruthStatus | "context" | "planning_proxy";
  validation_status: "blocked" | "computationally_verified" | "reference_compared" | "externally_validated" | "governance_approved";
  method_name: string;
  method_version: string;
  source_inputs: string[];
  parameters: Record<string, unknown>;
  interpretation: string;
  limitations: string[];
  artifact_path: string | null;
  artifact_sha256: string | null;
  quality: Record<string, unknown>;
  visualization: { kind?: "categorical" | "continuous"; valueKey?: string; palette?: Record<string, string>; fallbackColor?: string };
  geojson: GeoJsonFeatureCollection;
  legend: Array<{ key: string; label: string; color: string }>;
};

export type CityMapData = {
  cityId: string;
  cityName: string;
  viewBox: { width: number; height: number };
  boundary: Point[];
  heatZones: CityMapOverlay[];
  accessZones: CityMapOverlay[];
  fullHeatZoneCount?: number;
  fullAccessZoneCount?: number;
  fullFiedlerPartitionCount?: number;
  displayFeatureLimit?: number;
  legend: CityMapLegendItem[];
  highlights: CityMapHighlight[];
  artifactPaths: string[];
  bounds: CityMapBounds | null;
  studyAreaGeojson: GeoJsonFeatureCollection | null;
  thermalSourceFootprintGeojson?: GeoJsonFeatureCollection | null;
  boundaryGeojson: GeoJsonFeatureCollection | null;
  /** Optional QA-masked observed thermal cells when a city has a GeoJSON thermal candidate. */
  observedHeatGeojson?: GeoJsonFeatureCollection | null;
  heatGeojson: GeoJsonFeatureCollection | null;
  accessGeojson: GeoJsonFeatureCollection | null;
  /** Static CDN-backed overlays keep large city grids out of the serverless response body. */
  overlayAssets?: {
    coolingAccessUrl?: string | null;
    cheegerUrl?: string | null;
    actionReadinessUrl?: string | null;
    fiedlerPartitionUrl?: string | null;
    observedHeatUrl?: string | null;
  };
  actionReadinessGeojson?: GeoJsonFeatureCollection | null;
  fiedlerPartitionGeojson?: GeoJsonFeatureCollection | null;
  thermalSources: CityThermalSource[];
  advancedLayers: AdvancedMapLayer[];
  heatSinkPointsGeojson?: GeoJsonFeatureCollection | null;
  heatSinkCellsGeojson?: GeoJsonFeatureCollection | null;
  liveThermalAdapter: CityLiveThermalAdapter;
  truthMode: CityMapTruthMode;
  layerProvenance: CityMapLayerProvenance[];
  narrative: string;
};

/** Bounded geometry contract used by the scenario before/after comparison. */
export type CityComparisonMapData = Pick<
  CityMapData,
  "cityId" | "cityName" | "boundary" | "heatZones" | "accessZones" | "bounds" | "fullHeatZoneCount" | "fullAccessZoneCount" | "displayFeatureLimit"
>;

export type CitySpectral = {
  cityId: string;
  summary: string;
  cheegerFeatureCount: number;
  coolingZoneCount: number;
  cheegerHighlights: Array<{ label: string; value: number; description: string }>;
  coolingHighlights: Array<{ label: string; value: number; description: string }>;
  artifactPaths: string[];
};

export type MitigationLabBaseline = {
  id: string;
  version: string;
  name: string;
  width: number;
  height: number;
  priority: number[];
  limitations: string[];
  provenance: string[];
};

export type MitigationLabGraphBaseline = {
  graphId: string;
  version: string;
  nodes: Array<{ id: number; x: number; y: number; label: string }>;
  edges: Array<{ source: number; target: number; weight: number }>;
  sinkNodeIds: number[];
  sharedMetrics: Array<"lambda2" | "conductance" | "percolation" | "sink_reliability">;
  limitations: string[];
};

export type MitigationLabGraphDelta = {
  graphId: string;
  redundantLinks: number;
  lambda2Baseline: number;
  lambda2Intervention: number;
  phiBaseline: number;
  phiIntervention: number;
  reliabilityBaseline: number;
  reliabilityIntervention: number;
  notes: string[];
};

// Map overlay types used by city-heat-map component
export type OverlayLayer = "heat" | "cooling";
export type OverlayEntry = {
  key: string;
  layer: OverlayLayer;
  color: string;
  layerLabel: string;
  overlay: CityMapOverlay;
};

// Scenario service types
export type ScenarioPlacementAnchor = {
  id: string;
  layer: string;
  lng: number;
  lat: number;
};

export type ScenarioPlacementScore = {
  total: number;
  confidence: number;
  evidence: number;
  priority: number;
  layerFit: number;
  separation: number;
  rationale: string;
};

// Alias for compatibility with existing code
export type ThermalSource = CityThermalSource;

export type HeatSinkRankedZone = {
  rank: number;
  cellId: string;
  centroid: [number, number];
  potentialScore: number;
  tier: "Peak" | "High" | "Moderate" | "Baseline";
  classification: string;
  fiedlerEntry: number;
  fiedlerLeverage: number;
  heatKernelReachPct: number;
  conductance: number;
  resistanceProxy: number;
  cheegerBoundary: boolean;
  coolingSink: boolean;
  estimatedReliefC: number;
  rationale: string;
};

export type HeatSinkAnalysisPayload = {
  cityId: string;
  cityName: string;
  available: boolean;
  parameters: {
    tau: number;
    fiedlerWeight: number;
    seamPermeability: number;
  };
  summary: {
    totalCells: number;
    highPotentialCells: number;
    peakPotentialCells: number;
    peakPotentialScore: number;
    meanConductance: number;
    baselineLambda2: number;
    effectiveLambda2: number;
    bridgeableCells: number;
    reachableSharePct: number;
  };
  boundaryGeojson: GeoJsonFeatureCollection | null;
  cellsGeojson: GeoJsonFeatureCollection;
  heatmapPointsGeojson: GeoJsonFeatureCollection;
  rankedZones: HeatSinkRankedZone[];
  methodology: string[];
  limitations: string[];
};

