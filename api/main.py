from __future__ import annotations

import hashlib
import json
import math
import os
import re
import sqlite3
import threading
import time
from contextlib import asynccontextmanager
from functools import lru_cache
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Annotated
from uuid import uuid4

import networkx as nx
import numpy as np
from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.concurrency import run_in_threadpool
from starlette.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field

from api.access_control import AccessControl, MutationAccessMiddleware
from api.di_container import create_city_service, create_run_service
from api.error_handling import (
    RobustErrorHandlingMiddleware,
    RequestResponseLoggingMiddleware,
    HealthMonitoringMiddleware,
)
from api.health_monitoring import HealthMonitor, MemoryHealthChecker
from api.http_middleware import build_api_logger, install_http_middleware
from api.routers.artifacts import create_artifacts_router
from api.routers.runs import create_runs_router
from api.routers.sensor_validation import router as sensor_validation_router
from api.routers.spectral_filter import router as spectral_filter_router
from api.routers.system import create_system_router
from api.run_queue import DurableRunQueue
from core.city_experience import (
    all_artifact_specs,
    artifact_path,
    bundled_package_payload,
    bundled_package_specs,
    city_experience_payload,
    resolve_city_experience,
)
from core.city_maps import city_map_payload
from core.city_package_contract import validate_bundled_package
from core.city_onboarding_contract import validate_city_onboarding
from core.city_strategies import (
    _is_unit_cost_status,
    allocation_summary,
    benchmark_scenario,
    benchmark_summary,
    cost_source_by_id,
    evidence_summary,
    exhaustive_estimate_summary,
    normalize_planning_mode,
)
from core.cities import city_onboarding_summary, city_release_stage, get_city_profile, is_bundled_city, list_city_profiles, normalize_city_key, resolve_boundary_path, validate_boundary_bounds
from core.percolation import percolation_scan
from core.graph import build_weighted_grid
from core.pipeline import _preprocess, _sink_nodes
from core.reliability import reliability_to_sinks
from core.robustness_metrics import evaluate_graph_delta
from core.spectra import lambda2_and_fiedler, sweep_conductance

logger = build_api_logger()

# Shared bound for both local and serverless execution. Keeping this below the
# pure-NumPy fallback's pair-scan ceiling prevents a city with a large overlay
# from becoming empty only when SciPy is unavailable in deployment.
MAX_INTERACTIVE_GRAPH_CELLS = 1800
_heat_sink_cache_guard = threading.Lock()
_heat_sink_cache_locks: dict[str, threading.Lock] = {}

@asynccontextmanager
async def app_lifespan(_: FastAPI):
    """Run background workers only for a persistent local API process."""
    if not is_serverless_runtime():
        _RUN_QUEUE.start()
        _resume_live_thermal_workers()
    try:
        yield
    finally:
        if not is_serverless_runtime():
            _RUN_QUEUE.stop()
            for city_id in list(_LIVE_THERMAL_WORKERS.keys()):
                _stop_live_thermal_worker(city_id)


app = FastAPI(title="Urban Heat Democratization API", lifespan=app_lifespan)
APP_STARTED_AT = time.time()
_ACCESS_CONTROL = AccessControl.from_env()


def is_serverless_runtime() -> bool:
    """Return whether this process is running in a short-lived function host.

    Vercel functions may reuse an instance, but neither its process lifetime nor
    writable filesystem is durable. The serverless mode therefore uses `/tmp`
    only as scratch space and never depends on background threads for a user
    visible result.
    """
    configured_mode = os.getenv("UHD_RUNTIME_MODE", "").strip().lower()
    return configured_mode == "serverless" or os.getenv("VERCEL", "") == "1"


def cors_origins_from_env() -> list[str]:
    """Return explicit browser origins; wildcard credentials are never valid."""
    configured = os.getenv("UHD_CORS_ORIGINS", "")
    if configured.strip():
        return [origin.strip() for origin in configured.split(",") if origin.strip()]
    # Local-first defaults. Production deployments must set UHD_CORS_ORIGINS.
    return [
        "http://127.0.0.1:5173",
        "http://localhost:5173",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins_from_env(),
    allow_credentials=True,
    allow_methods=["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Accept", "Content-Type", "Origin", "X-API-Key", "X-Request-ID", "X-Workspace-ID"],
)

# GeoJSON-heavy city responses can exceed 10 MB before compression. Apply the
# optimization once at the HTTP boundary so every city and route benefits.
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)

# Add robustness middleware layers
app.add_middleware(HealthMonitoringMiddleware)
app.add_middleware(RequestResponseLoggingMiddleware)
app.add_middleware(RobustErrorHandlingMiddleware)

# One default-deny boundary protects every current and future API mutation.
# It is installed before request tracing so authentication failures still get
# the same request ID and security headers as every other response.
app.add_middleware(
    MutationAccessMiddleware,
    access_control_provider=lambda: _ACCESS_CONTROL,
)

install_http_middleware(app, logger)

# Initialize health monitor
_HEALTH_MONITOR = HealthMonitor()
_HEALTH_MONITOR.register_checker(MemoryHealthChecker())


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class CityProfileResponse(BaseModel):
    id: str
    name: str
    region: str
    population: str
    status: str
    bundled: bool = False
    releaseStage: str = "upload_first"
    reviewCandidateAvailable: bool = False
    boundaryAvailable: bool = False
    baselineTempC: float | None
    canopyCoverage: str
    planningCostMultiplier: float
    description: str
    onboarding: dict[str, object] | None = None
    expectedBounds: tuple[float, float, float, float] | None = None


class AddressAdviceLayerResponse(BaseModel):
    label: str
    status: str
    detail: str
    sourceName: str
    provider: str
    resolutionM: int | None = None
    artifactUrl: str | None = None


class AddressAdviceContextResponse(BaseModel):
    cityId: str
    cityName: str
    status: str
    coverage: str
    analysisScale: str
    spectralStatus: str
    spectralDetail: str
    layers: list[AddressAdviceLayerResponse]
    limits: list[str]
    generatedAt: str


class CityOnboardingResponse(BaseModel):
    city: CityProfileResponse
    boundary_path: str | None
    boundary_available: bool


class ScenarioActionResponse(BaseModel):
    interventionId: str
    name: str
    category: str
    measurementUnit: str | None = None
    costStatus: str
    priorityRank: int | None
    targetQuantity: int | None = None
    unitCostUsd: int | None = None
    estimatedProgramCostUsd: int | None = None
    allocatedBudgetUsd: int | None
    allocationBasis: str
    rationale: str
    rankingScore: float | None = None
    rankingMethod: str = "Comparative priority rank; not a causal effect estimate."
    evidenceBasis: str = "comparative_source"
    uncertaintyLevel: str = "high"


class ScenarioAllocationSummaryResponse(BaseModel):
    totalAllocatedBudgetUsd: int
    unallocatedBudgetUsd: int
    allocationCoveragePct: float
    allocationMethod: str


class ScenarioEvidenceSummaryResponse(BaseModel):
    verifiedUnitCostCount: int
    rankingOnlyCount: int
    benchmarkOnlyCount: int
    readinessLabel: str
    explanation: str
    recommendationStatus: str = "benchmark_only"
    evidenceScope: str = "upload_first"
    truthStatus: str = "unknown"
    limitations: list[str] = []
    plainLanguage: str = ""


class ScenarioBenchmarkSummaryResponse(BaseModel):
    wholeCityBenchmarkUsd: int | None
    budgetGapUsd: int | None
    budgetCoveragePct: float | None
    benchmarkLabel: str
    explanation: str


class ScenarioExhaustiveEstimateSummaryResponse(BaseModel):
    available: bool
    estimatedCostUsd: int | None
    fundedCostUsd: int
    remainingGapUsd: int | None
    coveragePct: float | None
    costableActions: int
    methodology: str


class ScenarioRecordResponse(BaseModel):
    id: str
    label: str
    cityId: str
    planningMode: str = "benchmark_share"
    budgetUsd: int
    estimatedCostUsd: int | None
    heatReductionC: float | None
    equityScore: float | None
    confidence: float | None
    summary: str
    recommendedActions: list[ScenarioActionResponse]
    allocationSummary: ScenarioAllocationSummaryResponse
    evidenceSummary: ScenarioEvidenceSummaryResponse
    benchmarkSummary: ScenarioBenchmarkSummaryResponse
    exhaustiveEstimateSummary: ScenarioExhaustiveEstimateSummaryResponse


class RunRecordResponse(BaseModel):
    id: str
    cityId: str
    scenario: str
    queueJobId: str | None = None
    status: str
    progress: int
    updatedAt: str
    outputs: list[str]
    summary: str = ""
    outputArtifactIds: list[str] = []
    logs: list[str] = []


class RunDetailResponse(RunRecordResponse):
    cityName: str | None = None
    createdAt: str | None = None
    notes: list[str] = []


class ArtifactRecordResponse(BaseModel):
    id: str
    name: str
    kind: str
    description: str
    downloadUrl: str
    preview: str
    previewGeometry: list[list[CityMapPoint]] = []


class CityDataRegistrationRequest(BaseModel):
    thermal_inputs_registered: bool | None = Field(default=None, alias="thermalInputsRegistered")
    artifact_bundle_registered: bool | None = Field(default=None, alias="artifactBundleRegistered")
    bottleneck_overlay_registered: bool | None = Field(default=None, alias="bottleneckOverlayRegistered")
    cooling_overlay_registered: bool | None = Field(default=None, alias="coolingOverlayRegistered")
    thermal_inputs_path: str | None = Field(default=None, alias="thermalInputsPath")
    artifact_bundle_path: str | None = Field(default=None, alias="artifactBundlePath")
    bottleneck_overlay_path: str | None = Field(default=None, alias="bottleneckOverlayPath")
    cooling_overlay_path: str | None = Field(default=None, alias="coolingOverlayPath")


class CityDataRegistrationResponse(BaseModel):
    cityId: str
    thermalInputsRegistered: bool
    artifactBundleRegistered: bool
    bottleneckOverlayRegistered: bool
    coolingOverlayRegistered: bool
    thermalInputsPath: str | None = None
    artifactBundlePath: str | None = None
    bottleneckOverlayPath: str | None = None
    coolingOverlayPath: str | None = None
    verifiedPaths: dict[str, bool]
    contentValid: dict[str, bool]
    contentLabels: dict[str, str]


class RobustnessLabResponse(BaseModel):
    title: str
    summary: str
    pValues: list[float]
    baselinePercolation: list[float]
    interventionPercolation: list[float]
    lambda2Baseline: float
    lambda2Intervention: float
    phiBaseline: float
    phiIntervention: float
    reliabilityBaseline: float
    reliabilityIntervention: float
    notes: list[str]
    reference: "RobustnessReferenceResponse"


class RobustnessReferenceResponse(BaseModel):
    label: str
    source: str
    provider: str
    resolutionM: int
    rasterShape: list[int]
    graphNodes: int
    graphEdges: int
    inferredCoolingSinks: int
    scope: str
    limitations: str


class RobustnessLabExperimentRequest(BaseModel):
    """Bounded controls for the synthetic, repeatable robustness demonstration."""

    edge_retention: float = Field(default=0.7, ge=0.1, le=1.0, alias="edgeRetention")
    trials: int = Field(default=256, ge=32, le=2048)
    redundant_links: int = Field(default=1, ge=0, le=3, alias="redundantLinks")


class TrustProtocolStepResponse(BaseModel):
    id: str
    title: str
    status: str
    detail: str


class TrustManifestEntryResponse(BaseModel):
    label: str
    path: str
    exists: bool
    sha256: str | None = None
    sizeBytes: int | None = None
    note: str


class TrustAuditResponse(BaseModel):
    cityId: str
    cityName: str
    generatedAt: str
    summary: str
    benchmarkProtocol: list[TrustProtocolStepResponse]
    reproducibilityManifest: list[TrustManifestEntryResponse]
    provenanceAudit: list[TrustProtocolStepResponse]
    notes: list[str]


class BenchmarkSuiteCaseResponse(BaseModel):
    id: str
    label: str
    budgetUsd: int
    planningMode: str
    actionCount: int
    confidence: float | None
    allocationCoveragePct: float
    benchmarkLabel: str
    exhaustiveAvailable: bool
    summary: str
    sourceNote: str


class BenchmarkSuiteResponse(BaseModel):
    cityId: str
    cityName: str
    generatedAt: str
    headline: str
    cases: list[BenchmarkSuiteCaseResponse]
    notes: list[str]


class CityMapPoint(BaseModel):
    x: float
    y: float


class CityMapOverlay(BaseModel):
    id: str
    label: str
    score: float
    scoreClass: str
    points: list[CityMapPoint]
    properties: dict[str, object] | None = None
    name: str | None = None
    description: str | None = None


class CityMapBounds(BaseModel):
    minLng: float
    minLat: float
    maxLng: float
    maxLat: float


class CityThermalSourceResponse(BaseModel):
    id: str
    label: str
    sourceName: str
    provider: str
    sensor: str
    resolutionM: int
    meanTempC: float
    stdTempC: float
    minTempC: float
    maxTempC: float
    thresholdTempC: float
    corridorQuantile: float
    truthStatus: str = "observed"
    # Candidate GeoJSON sources may not have a separate metadata artifact.
    # Keep the response contract faithful to the source instead of fabricating
    # a metadata path and failing the entire city map response.
    filePath: str | None = None
    metadataPath: str | None = None
    sceneId: str | None = None
    capturedAt: str | None = None
    publishedAt: str | None = None
    adapterKind: str | None = None
    granuleConceptId: str | None = None
    sceneBrowseUrl: str | None = None
    sceneDataUrl: str | None = None
    sceneMetadataUrl: str | None = None
    bounds: CityMapBounds
    surfaceGeojson: dict[str, object]
    corridorGeojson: dict[str, object]
    modeledCellCount: int = 0
    observedCellCount: int = 0
    validationRmseC: float | None = None
    promotionException: str | None = None


class CityLiveThermalAdapterResponse(BaseModel):
    status: str
    headline: str
    detail: str
    providerTargets: list[str]
    lastUpdated: str | None = None
    lastAttemptedAt: str | None = None
    latestSceneCapturedAt: str | None = None
    latestSourceLabel: str | None = None
    activeSourceCount: int = 0
    autoRefreshEnabled: bool = False
    autoRefreshAvailable: bool = False
    refreshIntervalSec: int | None = None
    usingBackupData: bool = False
    backupAvailable: bool = False


class CityMapLayerProvenanceResponse(BaseModel):
    id: str
    label: str
    truthStatus: str
    sourceType: str
    filePath: str | None = None
    method: str
    primaryFields: list[str]
    limitations: list[str]


class AdvancedMapLayerResponse(BaseModel):
    id: str
    family: str
    display_label: str
    truth_status: str
    validation_status: str
    method_name: str
    method_version: str
    source_inputs: list[str]
    parameters: dict[str, object]
    interpretation: str
    limitations: list[str]
    artifact_path: str | None = None
    artifact_sha256: str | None = None
    quality: dict[str, object]
    visualization: dict[str, object]
    geojson: dict[str, object]
    legend: list[dict[str, str]]


class CityMapTruthModeResponse(BaseModel):
    headline: str
    interpretationStatus: str
    methodology: str
    caution: str
    notes: list[str]


class CityMapResponse(BaseModel):
    cityId: str
    cityName: str
    viewBox: dict[str, float]
    boundary: list[CityMapPoint]
    heatZones: list[CityMapOverlay]
    accessZones: list[CityMapOverlay]
    legend: list[dict[str, str]]
    highlights: list[dict[str, object]]
    artifactPaths: list[str]
    bounds: CityMapBounds | None = None
    studyAreaGeojson: dict[str, object] | None = None
    boundaryGeojson: dict[str, object] | None = None
    heatGeojson: dict[str, object] | None = None
    observedHeatGeojson: dict[str, object] | None = None
    accessGeojson: dict[str, object] | None = None
    overlayAssets: dict[str, str | None] | None = None
    fiedlerPartitionGeojson: dict[str, object] | None = None
    actionReadinessGeojson: dict[str, object] | None = None
    thermalSources: list[CityThermalSourceResponse]
    advancedLayers: list[AdvancedMapLayerResponse]
    liveThermalAdapter: CityLiveThermalAdapterResponse
    truthMode: CityMapTruthModeResponse
    layerProvenance: list[CityMapLayerProvenanceResponse]
    narrative: str


class SpectralHighlight(BaseModel):
    label: str
    value: float
    description: str


class CitySpectralResponse(BaseModel):
    cityId: str
    summary: str
    cheegerFeatureCount: int
    coolingZoneCount: int
    cheegerHighlights: list[SpectralHighlight]
    coolingHighlights: list[SpectralHighlight]
    artifactPaths: list[str]


class MitigationLabBaselineResponse(BaseModel):
    id: str
    version: str
    name: str
    width: int
    height: int
    priority: list[float]
    limitations: list[str]
    provenance: list[str]


class SerializedGraphNodeResponse(BaseModel):
    id: int
    x: float
    y: float
    label: str


class SerializedGraphEdgeResponse(BaseModel):
    source: int
    target: int
    weight: float


class MitigationLabGraphBaselineResponse(BaseModel):
    graphId: str
    version: str
    nodes: list[SerializedGraphNodeResponse]
    edges: list[SerializedGraphEdgeResponse]
    sinkNodeIds: list[int]
    sharedMetrics: list[str]
    limitations: list[str]


class MitigationLabGraphDeltaRequest(BaseModel):
    redundantLinks: int = Field(default=0, ge=0, le=3)


class MitigationLabGraphDeltaResponse(BaseModel):
    graphId: str
    redundantLinks: int
    lambda2Baseline: float
    lambda2Intervention: float
    phiBaseline: float
    phiIntervention: float
    reliabilityBaseline: float
    reliabilityIntervention: float
    notes: list[str]


class MitigationCalibrationGateResponse(BaseModel):
    enabled: bool
    evidenceState: str
    requirements: list[str]
    reason: str


class StarterScenarioResponse(BaseModel):
    key: str
    label: str
    budgetUsd: int
    description: str


class StudyCardResponse(BaseModel):
    eyebrow: str
    title: str
    description: str


class CityExperienceResponse(BaseModel):
    cityId: str
    cityName: str
    bundled: bool
    summary: str
    readinessLabel: str
    defaultRunScenario: str
    defaultPackageId: str | None = None
    studyGuideArtifactId: str | None = None
    exportArtifactIds: list[str]
    runSeedArtifactIds: list[str]
    starterScenarios: list[StarterScenarioResponse]
    studyCards: list[StudyCardResponse]
    spectralAvailable: bool
    availablePackageIds: list[str]


class BundledPackageResponse(BaseModel):
    id: str
    city_id: str
    name: str
    audience: str
    summary: str
    artifactIds: list[str]
    studyGuideArtifactId: str | None = None
    boundaryArtifactId: str | None = None
    bottleneckArtifactId: str | None = None
    coolingArtifactId: str | None = None


class PackageValidationResponse(BaseModel):
    packageId: str
    cityId: str | None = None
    valid: bool
    errors: list[str]
    warnings: list[str]
    checks: list[dict[str, object]]


class PlanningReadinessResponse(BaseModel):
    cityId: str
    cityName: str
    bundled: bool
    readinessLabel: str
    narrative: str
    checks: list[dict[str, object]]


class PlannerValidationResponse(BaseModel):
    cityId: str
    cityName: str
    valid: bool
    errors: list[str]
    warnings: list[str]
    checks: list[dict[str, object]]


class CostSourceResponse(BaseModel):
    id: str
    name: str
    category: str
    estimatedCostUsd: int | None
    summary: str
    evidenceUrl: str
    sourceNote: str


class InterventionRecordResponse(BaseModel):
    id: str
    name: str
    category: str
    measurementUnit: str
    unitCostUsd: int | None
    targetQuantity: int | None = None
    costStatus: str
    priorityRank: int | None
    summary: str
    evidenceUrl: str
    sourceNote: str


class ScenarioCreateRequest(BaseModel):
    city_id: str = Field(alias="cityId")
    budget_usd: int = Field(alias="budgetUsd", ge=1)
    label: str | None = None
    preset_key: str | None = Field(default=None, alias="presetKey")
    planning_mode: str = Field(default="best_under_budget", alias="planningMode")


class ScenarioResetRequest(ScenarioCreateRequest):
    pass


class ScenarioResetResponse(BaseModel):
    clearedCount: int
    scenario: ScenarioRecordResponse


class RunCreateRequest(BaseModel):
    city_id: str = Field(alias="cityId")
    scenario: str


class WorkspaceMembershipResponse(BaseModel):
    id: str
    role: str


class AuthSessionResponse(BaseModel):
    userId: str
    displayName: str
    authEnforced: bool
    activeWorkspaceId: str
    memberships: list[WorkspaceMembershipResponse]


def _workspace_id_from_request(request: Request) -> str:
    workspace_id = request.headers.get("x-workspace-id", "default").strip()
    return workspace_id or "default"


def _safe_unpack_tuple(value: object, expected_len: int = 2, defaults: list[object] | None = None) -> tuple:
    """Safely unpack a tuple/list with fallback defaults for missing values."""
    if defaults is None:
        defaults = [None] * expected_len
    
    try:
        if isinstance(value, (tuple, list)):
            result = list(value[:expected_len])
            while len(result) < expected_len:
                result.append(defaults[len(result)])
            return tuple(result)
    except Exception:
        pass
    return tuple(defaults)


def _profile_to_city_response(profile_dict: dict[str, object]) -> dict[str, object]:
    key = str(profile_dict.get("key", profile_dict.get("id", "custom")))
    name = str(profile_dict.get("name", key.replace("-", " ").title()))
    demo_notes = str(profile_dict.get("demo_notes", ""))
    bundled = is_bundled_city(key)
    release_stage = city_release_stage(key)
    boundary_available = resolve_boundary_path(key, repo_root=_repo_root()) is not None
    return {
        "id": key,
        "name": name,
        "region": str(profile_dict.get("region", "Unknown")),
        "population": str(profile_dict.get("population", "Unknown")),
        "status": "Ready" if bundled else "Validated review" if release_stage == "validated_review" else "Research",
        "bundled": bundled,
        "releaseStage": release_stage,
        "reviewCandidateAvailable": release_stage == "validated_review",
        "boundaryAvailable": boundary_available,
        "baselineTempC": (
            float(profile_dict["baseline_temp_c"])
            if isinstance(profile_dict.get("baseline_temp_c"), (int, float))
            else None
        ),
        "canopyCoverage": str(profile_dict.get("canopy_coverage", "Unknown")),
        "planningCostMultiplier": float(profile_dict.get("planning_cost_multiplier", 1.0) or 1.0),
        "description": demo_notes or (f"{name} is bundled for immediate study." if bundled else f"{name} ready for onboarding."),
        "onboarding": profile_dict.get("onboarding") if isinstance(profile_dict.get("onboarding"), dict) else None,
        "expectedBounds": profile_dict.get("expected_bounds"),
    }


def _repo_data_path(filename: str) -> Path:
    return Path(__file__).resolve().parents[1] / "data" / filename


def _runtime_data_path(filename: str) -> Path:
    path = (
        Path("/tmp") / "urban_heat_democratization_runtime"
        if is_serverless_runtime()
        else Path(__file__).resolve().parents[1] / "data" / "runtime"
    )
    path.mkdir(parents=True, exist_ok=True)
    return path / filename


def _load_json_file(path: Path) -> dict[str, object] | list[dict[str, object]] | None:
    if not path.exists():
        return None
    with path.open() as handle:
        return json.load(handle)


def _save_json_file(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as handle:
        json.dump(payload, handle, indent=2)


def _save_text_file(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w") as handle:
        handle.write(text)


def _repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def _live_thermal_config_path() -> Path:
    return _repo_data_path("live_thermal_sources.json")


def _load_cost_sources() -> list[dict[str, object]]:
    path = _repo_data_path("cost_sources.json")
    if not path.exists():
        return []
    with path.open() as handle:
        payload = json.load(handle)
    sources = payload.get("sources", [])
    return [source for source in sources if isinstance(source, dict)]


def _load_interventions() -> list[dict[str, object]]:
    path = _repo_data_path("intervention_catalog.json")
    if not path.exists():
        return []
    with path.open() as handle:
        payload = json.load(handle)
    interventions = payload.get("interventions", [])
    base_records = [item for item in interventions if isinstance(item, dict)]
    unit_cost_path = _repo_data_path("intervention_unit_costs.json")
    if not unit_cost_path.exists():
        return base_records
    with unit_cost_path.open() as handle:
        unit_cost_payload = json.load(handle)
    unit_cost_rows = unit_cost_payload.get("unitCosts", [])
    overrides_by_id = {
        str(item.get("interventionId")): item
        for item in unit_cost_rows
        if isinstance(item, dict) and item.get("interventionId")
    }
    merged_records: list[dict[str, object]] = []
    for item in base_records:
        intervention_id = str(item.get("id", ""))
        override = overrides_by_id.get(intervention_id)
        if not isinstance(override, dict):
          merged_records.append(item)
          continue
        merged = dict(item)
        if override.get("unitCostUsd") is not None:
            merged["unitCostUsd"] = int(override.get("unitCostUsd", 0) or 0)
        if override.get("targetQuantity") is not None:
            merged["targetQuantity"] = int(override.get("targetQuantity", 0) or 0)
        if override.get("measurementUnit"):
            merged["measurementUnit"] = str(override.get("measurementUnit"))
        merged["costStatus"] = "seed_public_estimate"
        if override.get("summaryOverride"):
            merged["summary"] = str(override.get("summaryOverride"))
        if override.get("evidenceUrl"):
            merged["evidenceUrl"] = str(override.get("evidenceUrl"))
        if override.get("sourceNote"):
            merged["sourceNote"] = str(override.get("sourceNote"))
        merged_records.append(merged)
    return merged_records


def _artifact_catalog() -> list[dict[str, object]]:
    repo_root = _repo_root()
    records: list[dict[str, object]] = []
    for spec in all_artifact_specs():
        path = artifact_path(repo_root, spec.id)
        if path is not None:
            records.append(
                {
                    "id": spec.id,
                    "name": spec.name,
                    "kind": spec.kind,
                    "description": spec.description,
                    "downloadUrl": f"/api/v1/artifacts/{spec.id}",
                    "preview": _artifact_preview(path, spec.kind),
                    "previewGeometry": _artifact_preview_geometry(path, spec.kind),
                }
            )
    return records


def _artifact_path_by_id(artifact_id: str) -> Path | None:
    return artifact_path(_repo_root(), artifact_id)


def _artifact_record_by_id(artifact_id: str) -> dict[str, object] | None:
    return next((record for record in _artifact_catalog() if str(record.get("id")) == artifact_id), None)


def _artifact_preview(path: Path, kind: str) -> str:
    if not path.exists():
        return "Artifact file is not available."
    if kind == "geojson":
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            if payload.get("type") == "FeatureCollection":
                features = payload.get("features", [])
                return f"GeoJSON FeatureCollection with {len(features) if isinstance(features, list) else 0} feature(s)."
            return f"GeoJSON {payload.get('type', 'artifact')}."
        except Exception:
            return "GeoJSON artifact is present but could not be summarized."
    if kind == "markdown":
        text = path.read_text(encoding="utf-8", errors="ignore")
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        return " ".join(lines[:2])[:220] if lines else "Markdown artifact."
    if kind == "json":
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(payload, dict) and "sources" in payload and isinstance(payload["sources"], list):
                return f"JSON source catalog with {len(payload['sources'])} source record(s)."
            return "JSON artifact ready for download."
        except Exception:
            return "JSON artifact ready for download."
    return f"{kind.title()} artifact ready for download."


def _artifact_preview_geometry(path: Path, kind: str) -> list[list[dict[str, float]]]:
    if kind != "geojson" or not path.exists():
        return []
    features = _load_geojson_features(path)[:2]
    if not features:
        return []
    bounds = _collect_bounds(features)
    polygons: list[list[dict[str, float]]] = []
    for feature in features:
        geometry = feature.get("geometry")
        if not isinstance(geometry, dict):
            continue
        points = _geometry_points(geometry)
        if not points:
            continue
        normalized = _normalize_points(points, bounds)
        polygons.append([point.model_dump() for point in normalized])
    return polygons


def _file_sha256(path: Path) -> str | None:
    if not path.exists() or not path.is_file():
        return None
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def _trust_manifest_entry(label: str, path: Path, *, note: str, hash_file: bool = True) -> dict[str, object]:
    exists = path.exists()
    size_bytes = path.stat().st_size if exists and path.is_file() else None
    return {
        "label": label,
        "path": str(path),
        "exists": exists,
        "sha256": _file_sha256(path) if hash_file else None,
        "sizeBytes": size_bytes,
        "note": note,
    }


def _trust_audit(city_id: str) -> dict[str, object]:
    city_key = normalize_city_key(city_id)
    city_record = _CITY_STORE.get(city_key, {})
    profile = get_city_profile(city_key)
    experience = resolve_city_experience(city_key)
    bundled = is_bundled_city(city_key)
    city_name = str(city_record.get("name", profile.name))
    city_map = city_map_payload(city_key)
    live_adapter = city_map.get("liveThermalAdapter") if isinstance(city_map, dict) else None
    planner_validation = _planner_validation(city_key)
    scenario_count = sum(1 for item in _SCENARIO_STORE if item.get("cityId") == city_key)
    run_count = sum(1 for item in _RUN_STORE if item.get("cityId") == city_key)
    verified_unit_cost_count = sum(1 for item in _INTERVENTIONS if _is_unit_cost_status(item.get("costStatus")))
    benchmark_ready = bool(_COST_SOURCES)
    live_ready = bool(isinstance(live_adapter, dict) and live_adapter.get("autoRefreshAvailable"))
    reproducibility_manifest = [
        _trust_manifest_entry(
            "Implementation status",
            _repo_root() / "docs/IMPLEMENTATION_STATUS.md",
            note="Living record of what is done, partial, and remaining.",
        ),
        _trust_manifest_entry(
            "Master plan",
            _repo_root() / "docs/project/01_master_plan.md",
            note="Top-level mission and evidence hierarchy.",
        ),
        _trust_manifest_entry(
            "Phase roadmap",
            _repo_root() / "docs/project/03_phase_roadmap.md",
            note="Delivery sequence and trust-phase target.",
        ),
        _trust_manifest_entry(
            "Cost sources",
            _repo_root() / "data/cost_sources.json",
            note="Coarse benchmark anchors used by the scenario layer.",
        ),
        _trust_manifest_entry(
            "Intervention catalog",
            _repo_root() / "data/intervention_catalog.json",
            note="Comparative evidence catalog for scenario planning.",
        ),
        _trust_manifest_entry(
            "Verified unit costs",
            _repo_root() / "data/intervention_unit_costs.json",
            note="Dedicated seam for verified per-action unit-cost rows.",
        ),
        _trust_manifest_entry(
            "Runtime cities snapshot",
            _runtime_data_path("cities.json"),
            note="Persisted onboarding and city-readiness catalog.",
        ),
        _trust_manifest_entry(
            "Runtime scenarios snapshot",
            _runtime_data_path("scenarios.json"),
            note="Persisted what-if scenario history.",
        ),
        _trust_manifest_entry(
            "Runtime runs snapshot",
            _runtime_data_path("runs.json"),
            note="Persisted run history and audit trail.",
        ),
        _trust_manifest_entry(
            "Runtime SQLite store",
            _runtime_data_path("urban_heat_runtime.sqlite3"),
            note="SQLite mirror of the runtime state used for local persistence.",
            hash_file=False,
        ),
    ]
    if experience.spectral_bundle is not None:
        boundary_path = _artifact_path_by_id(experience.spectral_bundle.boundary_artifact_id)
        bottleneck_path = _artifact_path_by_id(experience.spectral_bundle.bottleneck_artifact_id)
        cooling_path = _artifact_path_by_id(experience.spectral_bundle.cooling_artifact_id)
        if boundary_path is not None:
            reproducibility_manifest.append(
                _trust_manifest_entry(
                    "Boundary artifact",
                    boundary_path,
                    note="Bundled boundary used to clip the city atlas.",
                )
            )
        if bottleneck_path is not None:
            reproducibility_manifest.append(
                _trust_manifest_entry(
                    "Bottleneck overlay",
                    bottleneck_path,
                    note="Bundled Cheeger bottleneck overlay.",
                )
            )
        if cooling_path is not None:
            reproducibility_manifest.append(
                _trust_manifest_entry(
                    "Cooling-access overlay",
                    cooling_path,
                    note="Bundled low-cooling-access overlay.",
                )
            )
    else:
        if city_record.get("boundaryPath"):
            boundary_path, _ = _safe_unpack_tuple(_safe_verify_city_path(str(city_record.get("boundaryPath"))), 2, ["", False])
            if boundary_path:
                reproducibility_manifest.append(
                    _trust_manifest_entry(
                        "Uploaded city boundary",
                        Path(boundary_path),
                        note="Uploaded boundary registered for this city.",
                    )
                )
        if city_record.get("artifactBundlePath"):
            artifact_path_value, _ = _safe_unpack_tuple(_safe_verify_city_path(str(city_record.get("artifactBundlePath"))), 2, ["", False])
            if artifact_path_value:
                reproducibility_manifest.append(
                    _trust_manifest_entry(
                        "Uploaded artifact bundle",
                        Path(artifact_path_value),
                        note="Uploaded local artifact bundle registered for this city.",
                    )
                )

    benchmark_protocol = [
        {
            "id": "observed-vs-derived",
            "title": "Keep observed layers separate from derived layers",
            "status": "ready" if city_map.get("truthMode") else "partial",
            "detail": "The map contract distinguishes observed inputs, derived spectral layers, and planning simplifications before they are shown to the user.",
        },
        {
            "id": "cost-honesty",
            "title": "Keep benchmark and unit-cost evidence separate",
            "status": "ready" if benchmark_ready else "missing",
            "detail": (
                f"{verified_unit_cost_count} verified unit-cost row(s) are available alongside benchmark sources."
                if verified_unit_cost_count
                else "The repository still relies on comparative benchmark evidence while the verified unit-cost table is empty."
            ),
        },
        {
            "id": "planner-validation",
            "title": "Check planner readiness before treating outputs as final",
            "status": "ready" if planner_validation.get("valid") else "partial",
            "detail": (
                "Planner validation is currently passing."
                if planner_validation.get("valid")
                else "Planner validation still reports warnings or missing pieces, so outputs remain planning-grade rather than final policy math."
            ),
        },
        {
            "id": "audit-trail",
            "title": "Preserve a reproducible audit trail",
            "status": "ready" if run_count > 0 or scenario_count > 0 else "partial",
            "detail": f"The local runtime currently tracks {scenario_count} scenario record(s) and {run_count} run record(s) for this city.",
        },
    ]
    provenance_audit = [
        {
            "id": "live-thermal",
            "title": "Live thermal adapter status",
            "status": "ready" if live_ready else "partial",
            "detail": (
                "Live Landsat and ECOSTRESS adapter metadata is configured and can refresh on the background worker."
                if live_ready
                else "Live thermal refresh is not yet configured for this city, so the atlas should be treated as backed by bundled or cached data."
            ),
        },
        {
            "id": "bundled-data",
            "title": "Bundled or registered city data",
            "status": "ready" if city_map.get("heatZones") or bundled else "partial",
            "detail": (
                "The bundled city ships with authoritative local overlay artifacts."
                if bundled
                else "Uploaded cities still need registered local inputs before the analysis stack is fully ready."
            ),
        },
        {
            "id": "runtime-store",
            "title": "Runtime persistence",
            "status": "ready" if _runtime_data_path("urban_heat_runtime.sqlite3").exists() else "partial",
            "detail": "Scenario, city, and run state are mirrored into local runtime storage for reproducible local review.",
        },
    ]
    summary = (
        f"Trust audit for {city_name}: the app now separates observed geometry, benchmark planning, and reproducibility artifacts, "
        "but the verified procurement table is still only partially populated."
    )
    return {
        "cityId": city_key,
        "cityName": city_name,
        "generatedAt": utc_now(),
        "summary": summary,
        "benchmarkProtocol": benchmark_protocol,
        "reproducibilityManifest": reproducibility_manifest,
        "provenanceAudit": provenance_audit,
        "notes": [
            "This trust layer is intentionally conservative and does not invent procurement precision.",
            "Use the manifest to inspect which files, logs, and benchmarks were present when a recommendation was generated.",
        ],
    }


def _benchmark_suite(city_id: str) -> dict[str, object]:
    city_key = normalize_city_key(city_id)
    city_record = _CITY_STORE.get(city_key, {})
    profile = get_city_profile(city_key)
    city_name = str(city_record.get("name", profile.name))
    verified_source_names = [
        str(item.get("name"))
        for item in _INTERVENTIONS
        if _is_unit_cost_status(item.get("costStatus"))
        and str(item.get("name", "")).strip()
    ]
    ranking_source_names = sorted(
        {
            str(source.get("name"))
            for source in _COST_SOURCES
            if str(source.get("category")) == "comparative ranking source" and str(source.get("name", "")).strip()
        }
    )
    source_note_parts = []
    if verified_source_names:
        source_note_parts.append(
            "Cost info comes from verified seed examples for " + ", ".join(verified_source_names) + "."
        )
    if ranking_source_names:
        source_note_parts.append(
            "Comparative ordering still traces back to " + ", ".join(ranking_source_names) + "."
        )
    source_note = " ".join(source_note_parts) if source_note_parts else "Source information is not available for this suite yet."
    cases = [
        (50_000, "best_under_budget", "Starter budget"),
        (250_000, "evidence_first", "Evidence-first"),
        (1_000_000, "benchmark_share", "Benchmark-share"),
        (5_000_000, "whole_city_benchmark", "Whole-city anchor"),
    ]
    payload_cases: list[dict[str, object]] = []
    for budget_usd, mode, label in cases:
        try:
            scenario = benchmark_scenario(
                city_key,
                city_name,
                budget_usd,
                _INTERVENTIONS,
                _COST_SOURCES,
                label=f"{city_name} {label}",
                planning_mode=normalize_planning_mode(mode),
            )
            allocation_summary_data = scenario.get("allocationSummary", {})
            if not isinstance(allocation_summary_data, dict):
                allocation_summary_data = {}
            allocation_coverage = allocation_summary_data.get("allocationCoveragePct", 0.0)
            if allocation_coverage is None:
                allocation_coverage = 0.0
            payload_cases.append(
                {
                    "id": scenario["id"],
                    "label": label,
                    "budgetUsd": budget_usd,
                    "planningMode": mode,
                    "actionCount": len(scenario.get("recommendedActions", [])),
                    "confidence": scenario.get("confidence"),
                    "allocationCoveragePct": float(allocation_coverage),
                    "benchmarkLabel": str(scenario.get("benchmarkSummary", {}).get("benchmarkLabel", "No benchmark available")),
                    "exhaustiveAvailable": bool(scenario.get("exhaustiveEstimateSummary", {}).get("available")),
                    "summary": str(scenario.get("summary", "")),
                    "sourceNote": source_note,
                }
            )
        except Exception as e:
            logger.error(f"Error generating scenario for {city_id} with budget ${budget_usd}: {str(e)}", exc_info=True)
            raise
    return {
        "cityId": city_key,
        "cityName": city_name,
        "generatedAt": utc_now(),
        "headline": "A compact benchmark suite now shows how the planner behaves across canonical budgets and planning modes.",
        "cases": payload_cases,
        "notes": [
            "This suite is intentionally deterministic so the interface can surface regressions and readiness issues quickly.",
            "It still depends on the repo's source-backed cost anchors; verified unit-cost rows will improve its precision when they are added.",
        ],
    }


@lru_cache(maxsize=1)
def _bundled_robustness_reference() -> dict[str, object]:
    """Describe the actual bundled thermal field without turning it into a forecast.

    The interactive district remains a deliberately small scenario. This cached
    reference makes the real graph construction visible: the same LST raster is
    normalized and converted to the weighted adjacency graph used by the main
    pipeline.
    """
    raster_path = _repo_root() / "data" / "thermal" / "landsat_lst.npy"
    metadata_path = _repo_root() / "data" / "metadata" / "thermal_sources.json"
    metadata: dict[str, object] = {}
    if metadata_path.exists():
        with metadata_path.open() as handle:
            metadata = json.load(handle).get("landsat", {})
    if not raster_path.exists():
        return {
            "label": "Bundled thermal reference unavailable",
            "source": "No bundled Landsat raster is available in this environment.",
            "provider": "Not available",
            "resolutionM": 0,
            "rasterShape": [],
            "graphNodes": 0,
            "graphEdges": 0,
            "inferredCoolingSinks": 0,
            "scope": "No reference graph could be constructed.",
            "limitations": "The interactive district is still only a teaching scenario.",
        }
    raw_lst = np.load(raster_path)
    lst01, _ = _preprocess(raw_lst, None)
    graph_result = _safe_unpack_tuple(build_weighted_grid(lst01, None, connect8=True, alpha=3.0, beta=0.6), 2, [nx.Graph(), False])
    graph = graph_result[0]
    sinks = _sink_nodes(graph, None, lst01)
    return {
        "label": "Bundled Landsat reference field",
        "source": str(metadata.get("source", "Landsat Collection 2 Surface Temperature")),
        "provider": str(metadata.get("provider", "USGS/NASA")),
        "resolutionM": int(metadata.get("resolution_m", 100)),
        "rasterShape": [int(size) for size in raw_lst.shape],
        "graphNodes": graph.number_of_nodes(),
        "graphEdges": graph.number_of_edges(),
        "inferredCoolingSinks": len(sinks),
        "scope": "The pipeline normalizes this bundled land-surface-temperature field, creates one node per valid raster cell, and joins adjacent cells with conductance weighted by local thermal gradient.",
        "limitations": "This is a study-scale land-surface-temperature input, not live weather, indoor temperature, parcel conditions, or a measure of a person’s ability to reach cooling.",
    }


def _toy_robustness_graphs(redundant_links: int = 1) -> tuple[nx.Graph, nx.Graph]:
    # An irregular synthetic district: compact neighborhoods at either end are
    # joined by a narrow three-edge corridor. It is intentionally not a grid
    # or a real city geography, but it makes a meaningful bottleneck visible.
    baseline = nx.Graph()
    baseline.add_edges_from(
        (
            (0, 1), (1, 8), (8, 0),  # cooling-hub neighborhood
            (1, 2), (2, 3), (3, 4),  # narrow central corridor
            (4, 5), (5, 6), (6, 7), (7, 4),  # eastern neighborhood
        )
    )
    for u, v in baseline.edges():
        baseline[u][v]["w"] = 1.0
        baseline[u][v]["cost"] = 1.0

    intervention = baseline.copy()
    # The project’s percolation and reliability routines model an edge as
    # retained or removed.  Add explicit redundant routes here so this
    # teaching intervention changes the same topology those routines test.
    for index, (u, v) in enumerate(((0, 3), (1, 4), (0, 4))):
        if index >= redundant_links:
            break
        intervention.add_edge(u, v, w=1.75, cost=1.0 / 1.75)
    return baseline, intervention


@lru_cache(maxsize=1)
def _mitigation_lab_graph_baseline() -> dict[str, object]:
    """Serialize the exact baseline graph used by the robustness lab.

    Coordinates are presentation metadata for the learning lab; topology and
    edge weights come directly from ``_toy_robustness_graphs(0)``. Keeping this
    contract separate makes the shared computational boundary auditable.
    """
    graph_result = _safe_unpack_tuple(_toy_robustness_graphs(0), 2, [nx.Graph(), nx.Graph()])
    graph = graph_result[0]
    positions = {
        0: (0.12, 0.50, "Cooling hub"), 1: (0.25, 0.31, "West shade gap"),
        2: (0.39, 0.43, "Central approach"), 3: (0.50, 0.52, "Narrow corridor"),
        4: (0.70, 0.52, "High heat-pressure zone"), 5: (0.75, 0.29, "North exposure"),
        6: (0.87, 0.41, "East route gap"), 7: (0.79, 0.68, "South access gap"),
        8: (0.18, 0.70, "Cooling-hub neighborhood"),
    }
    return {
        "graphId": "robustness-scenario-district-v1",
        "version": "1.0.0",
        "nodes": [
            {"id": node, "x": positions[node][0], "y": positions[node][1], "label": positions[node][2]}
            for node in sorted(graph.nodes())
        ],
        "edges": [
            {"source": min(source, target), "target": max(source, target), "weight": float(data["w"])}
            for source, target, data in sorted(graph.edges(data=True))
        ],
        "sinkNodeIds": [0],
        "sharedMetrics": ["lambda2", "conductance", "percolation", "sink_reliability"],
        "limitations": [
            "This is the same serialized nine-node teaching graph used by the robustness workflow, not the Boston study aggregate.",
            "Node positions and labels aid interpretation; they are not a geographic network or infrastructure design.",
            "Only an added cooling-access connection changes this graph scenario. Shade and surface placements remain priority-field explorations.",
        ],
    }


def _mitigation_lab_graph_delta(redundant_links: int) -> dict[str, object]:
    """Run the robustness workflow's graph-delta calculation for the lab."""
    result = _toy_robustness_payload(edge_retention=0.7, trials=256, redundant_links=redundant_links)
    return {
        "graphId": _mitigation_lab_graph_baseline()["graphId"],
        "redundantLinks": redundant_links,
        "lambda2Baseline": result["lambda2Baseline"],
        "lambda2Intervention": result["lambda2Intervention"],
        "phiBaseline": result["phiBaseline"],
        "phiIntervention": result["phiIntervention"],
        "reliabilityBaseline": result["reliabilityBaseline"],
        "reliabilityIntervention": result["reliabilityIntervention"],
        "notes": [
            "Computed by the same spectral, conductance, percolation, and sink-reliability helpers as the robustness workflow.",
            "One placed cooling-access node represents one bounded redundant-link scenario, up to three; this is a learning mapping, not an infrastructure recommendation.",
        ],
    }


def _toy_robustness_payload(
    edge_retention: float = 0.7,
    trials: int = 256,
    redundant_links: int = 1,
) -> dict[str, object]:
    graphs_result = _safe_unpack_tuple(_toy_robustness_graphs(redundant_links), 2, [nx.Graph(), nx.Graph()])
    baseline, intervention = graphs_result[0], graphs_result[1]
    p_values = np.linspace(0.1, 1.0, 10)
    metrics = evaluate_graph_delta(
        baseline,
        intervention,
        {0},
        p_values=list(map(float, p_values)),
        edge_retention=edge_retention,
        trials=trials,
    )
    return {
        "title": "Scenario robustness lab",
        "summary": "An irregular nine-node scenario district uses the same graph, spectral, percolation, and sink-reliability helpers as the scientific pipeline. Change the failure assumption and add redundant routes to see which measurements respond.",
        "pValues": list(map(float, p_values)),
        **metrics,
        "reference": _bundled_robustness_reference(),
        "notes": [
            "This is a teaching/demo lab, not a Boston city estimate.",
            "The same helper functions are used by the main scientific pipeline.",
            f"Each modeled edge is retained with probability {edge_retention:.0%}; sink reliability averages {trials:,} independent trials.",
            f"The comparison network adds {redundant_links} redundant route{'s' if redundant_links != 1 else ''}; it is a structural teaching scenario, not a design recommendation.",
            "Percolation treats edges as retained or removed; edge weight alone would not alter that particular stress test.",
        ],
    }


def _load_geojson_features(path: Path) -> list[dict[str, object]]:
    if not path.exists():
        return []
    with path.open() as handle:
        payload = json.load(handle)
    if payload.get("type") == "FeatureCollection":
        return [feature for feature in payload.get("features", []) if isinstance(feature, dict)]
    if payload.get("type") == "Feature":
        return [payload]
    return []


def _geojson_collection(path: Path | None) -> dict[str, object] | None:
    if path is None or not path.exists():
        return None
    try:
        with path.open(encoding="utf-8") as handle:
            payload = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return None
    if payload.get("type") == "FeatureCollection":
        return payload
    if payload.get("type") == "Feature":
        return {"type": "FeatureCollection", "features": [payload]}
    return None


def _feature_centroid(feature: dict[str, object]) -> tuple[float, float] | None:
    geometry = feature.get("geometry")
    if not isinstance(geometry, dict):
        return None
    points = _geometry_points(geometry)
    if not points:
        return None
    return (
        sum(point[0] for point in points) / len(points),
        sum(point[1] for point in points) / len(points),
    )


def _haversine_meters(left: tuple[float, float], right: tuple[float, float]) -> float:
    lat1, lat2 = math.radians(left[1]), math.radians(right[1])
    d_lat = math.radians(right[1] - left[1])
    d_lng = math.radians(right[0] - left[0])
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lng / 2) ** 2
    return 6_371_000 * 2 * math.asin(min(1.0, math.sqrt(h)))


def _empty_heat_sink_payload(city_id: str, city_name: str, parameters: dict[str, float], limitation: str) -> dict[str, object]:
    empty = {"type": "FeatureCollection", "features": []}
    return {
        "cityId": city_id,
        "cityName": city_name,
        "available": False,
        "parameters": parameters,
        "summary": {
            "totalCells": 0,
            "highPotentialCells": 0,
            "peakPotentialCells": 0,
            "peakPotentialScore": 0,
            "meanConductance": 0,
            "baselineLambda2": 0,
            "effectiveLambda2": 0,
            "bridgeableCells": 0,
            "reachableSharePct": 0,
        },
        "boundaryGeojson": None,
        "cellsGeojson": empty,
        "heatmapPointsGeojson": empty,
        "rankedZones": [],
        "methodology": ["Spectral heat-sink analysis requires a city package with spatial cells and documented graph attributes."],
        "limitations": [limitation],
    }


def _heat_sink_artifact_version(city_id: str) -> tuple[tuple[str, int, int], ...]:
    """Return a cheap cache version derived from the registered source files."""
    city_key = normalize_city_key(city_id)
    experience = resolve_city_experience(city_key)
    bundle = experience.spectral_bundle
    if bundle is None:
        return ((city_key, 0, 0),)

    repo_root = _repo_root()
    map_manifest_path = repo_root / "data" / "cities" / city_key / "metadata" / "map_layers.json"
    candidates = [
        artifact_path(repo_root, bundle.boundary_artifact_id),
        artifact_path(repo_root, bundle.bottleneck_artifact_id),
        artifact_path(repo_root, bundle.cooling_artifact_id),
        map_manifest_path,
    ]
    try:
        map_manifest = json.loads(map_manifest_path.read_text())
        layers = map_manifest.get("layers", {})
        graph_access = layers.get("graphCoolingAccess") if isinstance(layers, dict) else None
        if isinstance(graph_access, str):
            candidates.append(repo_root / graph_access)
    except (OSError, json.JSONDecodeError):
        pass
    versions: list[tuple[str, int, int]] = []
    for path in sorted({candidate for candidate in candidates if candidate is not None}, key=str):
        try:
            stat = path.stat()
            versions.append((str(path), stat.st_mtime_ns, stat.st_size))
        except OSError:
            versions.append((str(path), 0, 0))
    return tuple(versions)


@lru_cache(maxsize=128)
def _cached_heat_sink_analysis_payload(
    city_id: str,
    tau: float,
    fiedler_weight: float,
    seam_permeability: float,
    artifact_version: tuple[tuple[str, int, int], ...],
) -> dict[str, object]:
    # artifact_version is intentionally part of the cache key. The calculation
    # resolves the same registered files below, so changing any source file
    # creates a new immutable result without manual cache invalidation.
    del artifact_version
    return _compute_heat_sink_analysis_payload(city_id, tau, fiedler_weight, seam_permeability)


def _heat_sink_analysis_payload(city_id: str, tau: float = 1.2, fiedler_weight: float = 0.55, seam_permeability: float = 0.65) -> dict[str, object]:
    city_key = normalize_city_key(city_id)
    canonical = (
        city_key,
        round(min(3.0, max(0.2, float(tau))), 2),
        round(min(1.0, max(0.0, float(fiedler_weight))), 2),
        round(min(1.0, max(0.1, float(seam_permeability))), 2),
        _heat_sink_artifact_version(city_key),
    )
    with _heat_sink_cache_guard:
        key_lock = _heat_sink_cache_locks.setdefault(city_key, threading.Lock())
    # lru_cache alone permits duplicate work when two cold requests enter at
    # the same time. A per-city lock makes each artifact/parameter calculation
    # single-flight, bounds lock storage, and still allows cities to run in
    # parallel.
    with key_lock:
        return _cached_heat_sink_analysis_payload(*canonical)


def _compute_heat_sink_analysis_payload(city_id: str, tau: float = 1.2, fiedler_weight: float = 0.55, seam_permeability: float = 0.65) -> dict[str, object]:
    """Build the heat-sink response from the resolved city spectral bundle.

    This is intentionally artifact-driven: no city name or Boston-specific path
    is embedded in the calculation. A city becomes available when its
    ``CityExperienceSpec.spectral_bundle`` resolves boundary, bottleneck, and
    cooling-cell artifacts.
    """
    city_key = normalize_city_key(city_id)
    profile = get_city_profile(city_key)
    parameters = {
        "tau": round(min(3.0, max(0.2, float(tau))), 2),
        "fiedlerWeight": round(min(1.0, max(0.0, float(fiedler_weight))), 2),
        "seamPermeability": round(min(1.0, max(0.1, float(seam_permeability))), 2),
    }
    experience = resolve_city_experience(city_key)
    bundle = experience.spectral_bundle
    if bundle is None:
        return _empty_heat_sink_payload(city_key, profile.name, parameters, f"{profile.name} has no registered spectral bundle yet.")

    repo_root = _repo_root()
    boundary_path = artifact_path(repo_root, bundle.boundary_artifact_id)
    bottleneck_path = artifact_path(repo_root, bundle.bottleneck_artifact_id)
    access_path = artifact_path(repo_root, bundle.cooling_artifact_id)
    # The citywide cooling surface is a display overlay. Graph calculations
    # use the manifest-declared graph input so the Python and Node runtimes
    # cannot silently build different graphs from different resolutions.
    map_manifest_path = repo_root / "data" / "cities" / city_key / "metadata" / "map_layers.json"
    try:
        map_manifest = json.loads(map_manifest_path.read_text())
        layers = map_manifest.get("layers", {})
        graph_access = layers.get("graphCoolingAccess") if isinstance(layers, dict) else None
        if isinstance(graph_access, str):
            access_path = repo_root / graph_access
    except (OSError, json.JSONDecodeError):
        pass
    if boundary_path is None or bottleneck_path is None or access_path is None:
        return _empty_heat_sink_payload(city_key, profile.name, parameters, f"{profile.name} has a spectral bundle, but one or more artifact files are unavailable.")

    boundary = _geojson_collection(boundary_path)
    bottleneck_features = _load_geojson_features(bottleneck_path)
    access_features = _load_geojson_features(access_path)
    # Keep the endpoint within the pure-NumPy fallback's bounded pair-scan
    # budget. Local development may have SciPy/cKDTree installed, but the
    # Vercel function intentionally does not depend on SciPy; using a larger
    # cap made local and remote behavior diverge and returned an empty graph
    # remotely for Boston's 8,992-cell overlay.
    endpoint_sampling_note = "Interactive heat-sink graph uses all registered cells."
    if len(access_features) > MAX_INTERACTIVE_GRAPH_CELLS:
        stride = math.ceil(len(access_features) / MAX_INTERACTIVE_GRAPH_CELLS)
        access_features = access_features[::stride]
        endpoint_sampling_note = f"Interactive heat-sink graph sampled every {stride}th registered cell ({len(access_features)} of the full overlay) for bounded response time."
    bottleneck_by_cell = {
        str((feature.get("properties") or {}).get("cell_id", feature.get("id", ""))): feature.get("properties", {})
        for feature in bottleneck_features
        if isinstance(feature.get("properties", {}), dict)
    }
    cells: list[dict[str, object]] = []
    for feature in access_features:
        centroid = _feature_centroid(feature)
        geometry = feature.get("geometry")
        props = feature.get("properties")
        if centroid is None or not isinstance(geometry, dict) or not isinstance(props, dict):
            continue
        cell_id = str(props.get("cell_id", feature.get("id", len(cells))))
        merged = dict(props)
        merged.update(bottleneck_by_cell.get(cell_id, {}))
        access_score = float(merged.get(bundle.cooling_score_key, merged.get("cooling_access_score", 50)) or 50)
        resistance = float(merged.get("cooling_sink_resistance_proxy", 100 - access_score) or 0)
        cells.append({
            "cell_id": cell_id,
            "geometry": geometry,
            "centroid": centroid,
            "cheeger_side": str(merged.get("cheeger_side", "left")),
            "cheeger_boundary": bool(merged.get("cheeger_boundary", False)),
            "cheeger_fiedler": float(merged.get("cheeger_fiedler", 0) or 0),
            "cheeger_priority": float(merged.get(bundle.bottleneck_score_key, merged.get("cheeger_priority", 0)) or 0),
            "cooling_sink": bool(merged.get("cooling_sink", False)),
            "cooling_access_score": access_score,
            "resistance": resistance,
            "street_signal": float(merged.get("street_intervention_signal", 20) or 20),
            "lst": merged.get("lst") if isinstance(merged.get("lst"), (int, float)) else None,
            "ndvi": merged.get("ndvi") if isinstance(merged.get("ndvi"), (int, float)) else None,
        })
    n = len(cells)
    if n < 2:
        return _empty_heat_sink_payload(city_key, profile.name, parameters, f"{profile.name} does not have enough spatial cells for a graph analysis.")

    edges: list[tuple[int, int, float, bool]] = []
    edge_keys: set[tuple[int, int]] = set()
    # The bundled Boston surface is small enough for a simple scan, but a
    # city-sized composite may contain tens of thousands of cells. Use a
    # spatial nearest-neighbour index so onboarding a larger city does not
    # turn this endpoint into an O(n²) operation.
    try:
        from scipy.spatial import cKDTree

        coordinates = [(float(cell["centroid"][1]), float(cell["centroid"][0])) for cell in cells]
        tree = cKDTree(coordinates)
        _, neighbour_ids = tree.query(coordinates, k=min(4, n))
        neighbour_ids = np.atleast_2d(neighbour_ids)
        candidate_pairs = ((i, int(j)) for i, row in enumerate(neighbour_ids) for j in row if int(j) != i)
    except Exception:
        if n > 2000:
            return _empty_heat_sink_payload(city_key, profile.name, parameters, f"{profile.name} has too many cells for the available spatial graph index.")
        candidate_pairs = ((i, j) for i in range(n) for j in range(n) if i != j)
    for i, j in candidate_pairs:
        distance = _haversine_meters(cells[i]["centroid"], cells[j]["centroid"])
        if distance > 2800:
            continue
        key = (min(i, j), max(i, j))
        if key in edge_keys:
            continue
        edge_keys.add(key)
        cross_seam = cells[key[0]]["cheeger_side"] != cells[key[1]]["cheeger_side"]
        weight = math.exp(-((distance * distance) / (2 * 1600 * 1600)))
        edges.append((key[0], key[1], weight, cross_seam))

    def active_weight(edge: tuple[int, int, float, bool]) -> float:
        return edge[2] * (parameters["seamPermeability"] if edge[3] else 1.0)

    degree = [0.0] * n
    adjacency: list[list[tuple[int, float]]] = [[] for _ in range(n)]
    cut_weight = [0.0] * n
    for edge in edges:
        i, j, _, cross_seam = edge
        weight = active_weight(edge)
        degree[i] += weight
        degree[j] += weight
        adjacency[i].append((j, weight))
        adjacency[j].append((i, weight))
        if cross_seam:
            cut_weight[i] += weight
            cut_weight[j] += weight

    fiedler_values = np.array([float(cell["cheeger_fiedler"]) for cell in cells], dtype=float)
    if not np.any(np.abs(fiedler_values) > 1e-12):
        if n > 2000:
            # Large registered packages already carry the approved component
            # bottleneck priority. Use it as the released Fiedler-leverage
            # proxy rather than allocating an n-by-n dense eigensystem.
            priorities = np.array([float(cell["cheeger_priority"]) for cell in cells], dtype=float)
            span = max(1e-6, float(np.max(priorities) - np.min(priorities)))
            fiedler_values = (priorities - float(np.mean(priorities))) / span
            for i, value in enumerate(fiedler_values):
                cells[i]["cheeger_fiedler"] = float(value)
        else:
            matrix = np.zeros((n, n), dtype=float)
            for i in range(n):
                matrix[i, i] = degree[i]
            for i, j, base_weight, cross_seam in edges:
                weight = base_weight * (parameters["seamPermeability"] if cross_seam else 1.0)
                matrix[i, j] = matrix[j, i] = -weight
                matrix[i, i] += weight
                matrix[j, j] += weight
            inv = np.diag([1 / math.sqrt(max(1e-6, value)) for value in degree])
            values, vectors = np.linalg.eigh(inv @ matrix @ inv)
            fiedler_values = vectors[:, 1] if n > 1 else np.zeros(n)
            for i, value in enumerate(fiedler_values):
                cells[i]["cheeger_fiedler"] = float(value)
    max_abs_fiedler = max(1e-6, float(np.max(np.abs(fiedler_values))))

    signal = np.array([
        0.45 * (1.0 if cell["cooling_sink"] else 0.18)
        + 0.3 * (0.55 if cell["cheeger_boundary"] else 0.12)
        + 0.25 * max(0.0, min(1.0, float(cell["resistance"]) / 100))
        for cell in cells
    ], dtype=float)
    steps = max(3, round(parameters["tau"] * 10))
    for _ in range(steps):
        next_signal = np.zeros(n, dtype=float)
        for i in range(n):
            neighbor_sum = sum(weight / math.sqrt(max(1e-6, degree[i] * degree[j])) * signal[j] for j, weight in adjacency[i])
            next_signal[i] = 0.84 * signal[i] + 0.16 * neighbor_sum
        signal = next_signal
    min_signal, max_signal = float(np.min(signal)), float(np.max(signal))
    signal_span = max(1e-6, max_signal - min_signal)

    def lambda_proxy(permeability: float) -> float:
        deg = [0.0] * n
        weighted_edges: list[tuple[int, int, float]] = []
        for i, j, base_weight, cross_seam in edges:
            weight = base_weight * (permeability if cross_seam else 1.0)
            deg[i] += weight
            deg[j] += weight
            weighted_edges.append((i, j, weight))
        numerator = sum(weight * (fiedler_values[i] - fiedler_values[j]) ** 2 for i, j, weight in weighted_edges)
        denominator = sum(deg[i] * fiedler_values[i] ** 2 for i in range(n))
        return numerator / denominator if denominator > 1e-12 else 0.12

    baseline_lambda = round(lambda_proxy(0.25), 4)
    effective_lambda = round(lambda_proxy(parameters["seamPermeability"]) * (1 + 0.08 * parameters["tau"]), 4)
    results: list[dict[str, object]] = []
    for i, cell in enumerate(cells):
        local_conductance = max(0.0, min(1.0, cut_weight[i] / max(1e-6, degree[i])))
        fiedler_leverage = max(0.0, min(1.0, 0.55 * (1 - abs(fiedler_values[i]) / max_abs_fiedler) + (0.35 if cell["cheeger_boundary"] else 0) + max(0.0, min(1.0, float(cell["cheeger_priority"]) / 100)) * 0.25))
        reach = max(0.0, min(1.0, (signal[i] - min_signal) / signal_span))
        need = max(0.0, min(1.0, 0.65 * float(cell["resistance"]) / 100 + 0.35 * float(cell["street_signal"]) / 100))
        diffusion_weight = 0.55 - 0.25 * parameters["fiedlerWeight"]
        bridge_weight = 0.18 + 0.42 * parameters["fiedlerWeight"]
        relief_weight = max(0.12, 1 - diffusion_weight - bridge_weight)
        raw = diffusion_weight * reach + bridge_weight * fiedler_leverage + relief_weight * need + (0.12 if cell["cooling_sink"] else 0) + 0.08 * local_conductance
        score = round(max(8, min(99.4, raw * 100)), 1)
        classification = "High-Leverage Sink" if cell["cooling_sink"] and reach >= 0.45 else "Corridor Bridge" if cell["cheeger_boundary"] or fiedler_leverage >= 0.68 else "Thermal Relief Hub" if float(cell["resistance"]) >= 60 and reach >= 0.35 else "Neighborhood Pocket"
        tier = "Peak" if score >= 75 else "High" if score >= 60 else "Moderate" if score >= 40 else "Baseline"
        results.append({"cell": cell, "score": score, "tier": tier, "classification": classification, "fiedler_leverage": round(fiedler_leverage, 3), "reach": round(reach * 100, 1), "conductance": round(local_conductance, 3), "degree": round(degree[i], 2), "relief": round(0.4 + score / 100 * 1.45, 2)})
    results.sort(key=lambda item: float(item["score"]), reverse=True)
    def feature(result: dict[str, object], point: bool = False) -> dict[str, object]:
        cell = result["cell"]
        properties = {"cell_id": cell["cell_id"], "centroid_lng": round(float(cell["centroid"][0]), 5), "centroid_lat": round(float(cell["centroid"][1]), 5), "passive_cooling_potential": result["score"], "potential_class": result["tier"], "classification": result["classification"], "fiedler_leverage": result["fiedler_leverage"], "heat_kernel_reach_pct": result["reach"], "conductance": result["conductance"], "cooling_sink": cell["cooling_sink"], "cheeger_boundary": cell["cheeger_boundary"], "cooling_sink_resistance_proxy": cell["resistance"], "cooling_access_score": cell["cooling_access_score"], "estimated_relief_c": result["relief"]}
        return {"type": "Feature", "id": f"heatsink-{'pt-' if point else ''}{cell['cell_id']}", "geometry": {"type": "Point", "coordinates": cell["centroid"]} if point else cell["geometry"], "properties": properties}
    ranked_zones = []
    for rank, result in enumerate(results[:15], start=1):
        cell = result["cell"]
        ranked_zones.append({"rank": rank, "cellId": cell["cell_id"], "centroid": [round(cell["centroid"][0], 5), round(cell["centroid"][1], 5)], "potentialScore": result["score"], "tier": result["tier"], "classification": result["classification"], "fiedlerEntry": round(float(cell["cheeger_fiedler"]), 4), "fiedlerLeverage": result["fiedler_leverage"], "heatKernelReachPct": result["reach"], "conductance": result["conductance"], "resistanceProxy": cell["resistance"], "cheegerBoundary": cell["cheeger_boundary"], "coolingSink": cell["cooling_sink"], "estimatedReliefC": result["relief"], "rationale": "Existing modeled cooling-sink cell with diffusion reach." if cell["cooling_sink"] else "Modeled structural area balancing cooling resistance and graph connectivity."})
    return {
        "cityId": city_key, "cityName": profile.name, "available": True, "parameters": parameters,
        "summary": {"totalCells": n, "highPotentialCells": sum(float(r["score"]) >= 60 for r in results), "peakPotentialCells": sum(float(r["score"]) >= 75 for r in results), "peakPotentialScore": results[0]["score"], "meanConductance": round(sum(float(r["conductance"]) for r in results) / n, 3), "baselineLambda2": baseline_lambda, "effectiveLambda2": effective_lambda, "bridgeableCells": sum(r["classification"] == "Corridor Bridge" or r["cell"]["cheeger_boundary"] for r in results), "reachableSharePct": round(sum(float(r["reach"]) >= 45 for r in results) / n * 100, 1)},
        "boundaryGeojson": boundary, "cellsGeojson": {"type": "FeatureCollection", "features": [feature(r) for r in results]}, "heatmapPointsGeojson": {"type": "FeatureCollection", "features": [feature(r, True) for r in results]}, "rankedZones": ranked_zones,
        "methodology": [f"Constructed a {n}-node spatial graph from the city's registered cooling-access cells and bottleneck attributes.", f"Applied discrete normalized-Laplacian heat-kernel diffusion for tau={parameters['tau']}.", f"Scored cells using diffusion reach, Fiedler leverage, modeled cooling resistance, and seam conductance."],
        "limitations": ["This is a derived comparative planning signal, not a calibrated microclimate forecast or intervention guarantee.", "The result depends on the city package's spatial artifacts, graph assumptions, and documented provenance.", endpoint_sampling_note],
    }


@lru_cache(maxsize=32)
def _mitigation_lab_baseline(city_id: str) -> dict[str, object]:
    """Create a coarse, safe teaching grid from already-bundled study overlays.

    This deliberately returns a 64x64 aggregate only—not source polygons or
    a temperature surface—so the lab can retain provenance without becoming a
    second precision map endpoint.
    """
    city_key = normalize_city_key(city_id)
    profile = get_city_profile(city_key)
    experience = resolve_city_experience(city_key)
    cooling_path = (
        _artifact_path_by_id(experience.spectral_bundle.cooling_artifact_id)
        if experience.spectral_bundle is not None
        else None
    )
    features = _load_geojson_features(cooling_path) if cooling_path is not None else []
    width = height = 64
    priority = [0.18] * (width * height)
    centers: list[tuple[float, float, float]] = []
    for feature in features:
        geometry = feature.get("geometry", {}) if isinstance(feature, dict) else {}
        points = _geometry_points(geometry) if isinstance(geometry, dict) else []
        if not points:
            continue
        xs, ys = [point[0] for point in points], [point[1] for point in points]
        props = feature.get("properties", {}) if isinstance(feature, dict) else {}
        if isinstance(props, dict):
            raw_signal = props.get("street_intervention_signal")
            if isinstance(raw_signal, (int, float)):
                signal = float(raw_signal)
            else:
                signal = 100.0 - float(props.get("cooling_access_score", 0.0) or 0.0)
        else:
            signal = 0.0
        centers.append((sum(xs) / len(xs), sum(ys) / len(ys), min(1.0, max(0.0, signal / 100.0))))
    if centers:
        min_x, max_x = min(item[0] for item in centers), max(item[0] for item in centers)
        min_y, max_y = min(item[1] for item in centers), max(item[1] for item in centers)
        for x, y, signal in centers:
            ix = min(width - 1, max(0, round((x - min_x) / max(1e-9, max_x - min_x) * (width - 1))))
            iy = min(height - 1, max(0, round((y - min_y) / max(1e-9, max_y - min_y) * (height - 1))))
            priority[iy * width + ix] = max(priority[iy * width + ix], 0.2 + 0.65 * signal)
    return {
        "id": f"{city_key}-study-aggregate",
        "version": "1.0.0",
        "name": f"{profile.name} study-scale aggregate",
        "width": width,
        "height": height,
        "priority": priority,
        "limitations": [
            "Derived from the registered clipped cooling-access overlay as a coarse 64 x 64 aggregate.",
            "It omits source geometry, does not identify parcels or exact locations, and is not a temperature surface.",
            "It is a planning-study context, not a calibrated local response.",
        ],
        "provenance": [
            str(cooling_path.relative_to(_repo_root())) if cooling_path is not None else "No registered cooling-access artifact",
            f"{profile.name} registered city package",
            "Clipped overlay aggregated server-side before delivery.",
        ],
    }


def _boston_mitigation_lab_baseline() -> dict[str, object]:
    """Backward-compatible helper; the baseline implementation is generic."""
    return _mitigation_lab_baseline("boston")


def _planning_readiness(city_id: str) -> dict[str, object]:
    city_key = normalize_city_key(city_id)
    city_record = _CITY_STORE.get(city_key, {})
    profile = get_city_profile(city_key)
    experience = resolve_city_experience(city_key)
    city_name = str(city_record.get("name", profile.name))
    bundled = is_bundled_city(city_key)
    boundary_ready = False
    bottleneck_ready = False
    cooling_ready = False
    if experience.spectral_bundle is not None:
        boundary_ready = _artifact_path_by_id(experience.spectral_bundle.boundary_artifact_id) is not None
        bottleneck_ready = _artifact_path_by_id(experience.spectral_bundle.bottleneck_artifact_id) is not None
        cooling_ready = _artifact_path_by_id(experience.spectral_bundle.cooling_artifact_id) is not None
    if not bundled:
        boundary_path = str(city_record.get("boundaryPath", "")).strip()
        boundary_ready = bool(city_record.get("boundaryAvailable")) or bool(boundary_path and Path(boundary_path).exists())
    cost_ready = len(_COST_SOURCES) > 0
    run_ready = True
    verified_unit_cost_count = sum(1 for item in _INTERVENTIONS if _is_unit_cost_status(item.get("costStatus")))
    upload_city_status = str(city_record.get("status", "")).strip()
    registration = _city_data_registration_payload(city_key) if city_key in _CITY_STORE else {
        "verifiedPaths": {
            "thermalInputsPath": False,
            "artifactBundlePath": False,
            "bottleneckOverlayPath": False,
            "coolingOverlayPath": False,
        }
    }
    verified_paths = registration.get("verifiedPaths", {})
    content_valid = registration.get("contentValid", {})
    artifact_bundle_ready = bundled or bool(city_record.get("artifactBundleRegistered")) or bool(content_valid.get("artifactBundlePath"))
    raster_ready = bundled or bool(city_record.get("thermalInputsRegistered")) or bool(content_valid.get("thermalInputsPath"))
    if not bundled:
        bottleneck_ready = bool(city_record.get("bottleneckOverlayRegistered")) or bool(content_valid.get("bottleneckOverlayPath"))
        cooling_ready = bool(city_record.get("coolingOverlayRegistered")) or bool(content_valid.get("coolingOverlayPath"))
    uploaded_paths = [
        {
            "key": "thermalInputsPath",
            "label": "Thermal inputs",
            "registered": bool(city_record.get("thermalInputsRegistered")),
            "exists": bool(verified_paths.get("thermalInputsPath")),
            "contentValid": bool(content_valid.get("thermalInputsPath")),
        },
        {
            "key": "artifactBundlePath",
            "label": "Artifact bundle",
            "registered": bool(city_record.get("artifactBundleRegistered")),
            "exists": bool(verified_paths.get("artifactBundlePath")),
            "contentValid": bool(content_valid.get("artifactBundlePath")),
        },
        {
            "key": "bottleneckOverlayPath",
            "label": "Bottleneck overlay",
            "registered": bool(city_record.get("bottleneckOverlayRegistered")),
            "exists": bool(verified_paths.get("bottleneckOverlayPath")),
            "contentValid": bool(content_valid.get("bottleneckOverlayPath")),
        },
        {
            "key": "coolingOverlayPath",
            "label": "Cooling overlay",
            "registered": bool(city_record.get("coolingOverlayRegistered")),
            "exists": bool(verified_paths.get("coolingOverlayPath")),
            "contentValid": bool(content_valid.get("coolingOverlayPath")),
        },
    ]
    uploaded_paths_ready = all(
        (not item["registered"]) or (item["exists"] and item["contentValid"])
        for item in uploaded_paths
    )
    checks = [
        {
            "id": "boundary",
            "label": "Boundary availability",
            "status": "ready" if boundary_ready else "missing",
            "detail": (
                "The city boundary is bundled locally and can be studied immediately."
                if bundled and boundary_ready
                else "A real uploaded boundary is available for this city."
                if boundary_ready
                else "A usable boundary is not available yet."
            ),
        },
        {
            "id": "uploaded-data",
            "label": "Uploaded city data registration",
            "status": (
                "ready"
                if bundled or (boundary_ready and uploaded_paths_ready)
                else "partial"
                if boundary_ready
                else "missing"
            ),
            "detail": (
                "Bundled city data is already curated and local."
                if bundled
                else (
                    "Registered uploads are present and their file types/content checks are passing."
                    if boundary_ready and uploaded_paths_ready
                    else "The city boundary exists, but one or more registered uploaded files are missing or failing content checks."
                    if boundary_ready
                    else "No usable city boundary is registered yet."
                )
            ),
        },
        {
            "id": "bottlenecks",
            "label": "Heat bottleneck overlays",
            "status": "ready" if bottleneck_ready else ("partial" if boundary_ready and not bundled else "missing"),
            "detail": (
                "Cheeger bottleneck polygons are exported and downloadable."
                if bottleneck_ready
                else "A boundary is present, but bottleneck overlays have not yet been generated for this uploaded city."
                if boundary_ready and not bundled
                else "No exported bottleneck overlays are bundled yet."
            ),
        },
        {
            "id": "cooling-access",
            "label": "Cooling access overlays",
            "status": "ready" if cooling_ready else ("partial" if boundary_ready and not bundled else "missing"),
            "detail": (
                "Low-cooling-access polygons are exported and downloadable."
                if cooling_ready
                else "A boundary is present, but cooling-access overlays have not yet been generated for this uploaded city."
                if boundary_ready and not bundled
                else "No exported cooling-access overlays are bundled yet."
            ),
        },
        {
            "id": "city-status",
            "label": "City onboarding status",
            "status": "ready" if upload_city_status == "Ready" else ("partial" if upload_city_status == "Needs boundary" else "missing"),
            "detail": (
                f"City record is marked {upload_city_status} in the runtime catalog."
                if upload_city_status
                else "City status is not yet recorded in the runtime catalog."
            ),
        },
        {
            "id": "thermal-inputs",
            "label": "Thermal and land-cover inputs",
            "status": "ready" if raster_ready else ("partial" if boundary_ready and not bundled else "missing"),
            "detail": (
                f"{profile.name}'s registered study flow includes downstream thermal context from repository artifacts."
                if raster_ready
                else "A boundary is present, but no uploaded thermal, canopy, or land-cover inputs have been registered for this city yet."
                if boundary_ready and not bundled
                else "Thermal and land-cover inputs are not registered yet."
            ),
        },
        {
            "id": "artifact-bundle",
            "label": "Local artifact bundle",
            "status": "ready" if artifact_bundle_ready else ("partial" if boundary_ready and not bundled else "missing"),
            "detail": (
                "The city has downloadable local study artifacts."
                if artifact_bundle_ready
                else "The city has a boundary, but no exported local artifact bundle has been generated yet."
                if boundary_ready and not bundled
                else "No local artifact bundle is available yet."
            ),
        },
        {
            "id": "cost-sources",
            "label": "Source-backed cost references",
            "status": "ready" if cost_ready else "missing",
            "detail": "The app includes real benchmark and ranking references for mitigation planning." if cost_ready else "No real cost references are loaded.",
        },
        {
            "id": "run-audit",
            "label": "Run audit trail",
            "status": "ready" if run_ready else "missing",
            "detail": "Runs can be queued and inspected with notes, logs, and artifacts." if run_ready else "Run inspection is not available.",
        },
        {
            "id": "optimizer",
            "label": "Budget optimizer",
            "status": "ready" if verified_unit_cost_count > 0 else "partial",
            "detail": (
                f"Scenario planning is available, and {verified_unit_cost_count} verified unit-cost intervention row(s) are currently loaded. "
                "The optimizer now spends the full verified program cost when a row includes an explicit target quantity, and it uses exact knapsack search across the verified subset."
                if verified_unit_cost_count > 0
                else "Scenario planning is available, but no verified unit-cost intervention rows are currently loaded."
            ),
        },
    ]
    release_stage = city_release_stage(city_key)
    narrative = (
        f"{city_name} is available as a bundled study city with real local layers and a guided analysis workflow."
        if bundled
        else f"{city_name} has reviewed thermal evidence available; spectral, priority, and scenario capabilities remain unreleased."
        if release_stage == "thermal_only"
        else f"{city_name} is available as an upload-first city and its readiness now reflects whether a real boundary and downstream layers have actually been added."
    )
    return {
        "cityId": city_key,
        "cityName": city_name,
        "bundled": bundled,
        "readinessLabel": "Thermal evidence available" if release_stage == "thermal_only" else experience.readiness_label if bundled or release_stage == "validated_review" else "Upload-first city",
        "narrative": narrative,
        "checks": checks,
    }


def _planner_validation(city_id: str) -> dict[str, object]:
    readiness = _planning_readiness(city_id)
    checks = list(readiness.get("checks", []))
    city_key = normalize_city_key(city_id)
    city_record = _CITY_STORE.get(city_key, {})
    bundled = is_bundled_city(city_key)
    boundary_path = str(city_record.get("boundaryPath", "")).strip()
    try:
        boundary_result = _safe_unpack_tuple(_verify_city_path(boundary_path), 2, ["", False])
    except HTTPException:
        boundary_result = ["", False]
    boundary_resolved_path, boundary_exists = boundary_result[0], boundary_result[1]
    boundary_geojson_valid = False
    boundary_feature_count = 0
    registration_payload = _city_data_registration_payload(city_key) if city_key in _CITY_STORE else None
    if not bundled and boundary_resolved_path and boundary_exists:
        boundary_suffix = Path(boundary_resolved_path).suffix.lower()
        if boundary_suffix in {".geojson", ".json"}:
            try:
                boundary_feature_count = len(_load_geojson_features(Path(boundary_resolved_path)))
            except Exception:
                boundary_feature_count = 0
            boundary_geojson_valid = boundary_feature_count > 0
    errors: list[str] = []
    warnings: list[str] = []
    if not bundled:
        checks.insert(
            1,
            {
                "id": "boundary-content",
                "label": "Boundary GeoJSON content",
                "status": (
                    "ready"
                    if boundary_geojson_valid
                    else "partial"
                    if boundary_exists
                    else "missing"
                ),
                "detail": (
                    f"Boundary GeoJSON is present and exposes {boundary_feature_count} feature(s)."
                    if boundary_geojson_valid
                    else "The boundary path exists, but it is not a readable GeoJSON feature collection yet."
                    if boundary_exists
                    else "No usable boundary GeoJSON is registered for this uploaded city."
                ),
            },
        )
        if isinstance(registration_payload, dict):
            registered_items = [
                (
                    "thermalInputsPath",
                    bool(city_record.get("thermalInputsRegistered")) or bool(str(city_record.get("thermalInputsPath", "")).strip()),
                    "Thermal inputs",
                ),
                (
                    "artifactBundlePath",
                    bool(city_record.get("artifactBundleRegistered")) or bool(str(city_record.get("artifactBundlePath", "")).strip()),
                    "Artifact bundle",
                ),
                (
                    "bottleneckOverlayPath",
                    bool(city_record.get("bottleneckOverlayRegistered")) or bool(str(city_record.get("bottleneckOverlayPath", "")).strip()),
                    "Bottleneck overlay",
                ),
                (
                    "coolingOverlayPath",
                    bool(city_record.get("coolingOverlayRegistered")) or bool(str(city_record.get("coolingOverlayPath", "")).strip()),
                    "Cooling overlay",
                ),
            ]
            expected_items = [item for item in registered_items if item[1]]
            content_valid_map = registration_payload.get("contentValid", {})
            content_label_map = registration_payload.get("contentLabels", {})
            if expected_items:
                valid_count = sum(1 for key, _, _ in expected_items if bool(content_valid_map.get(key)))
                if valid_count == len(expected_items):
                    status = "ready"
                    detail = "All registered uploaded paths pass current content checks."
                else:
                    status = "partial"
                    failing_labels = [
                        label
                        for key, _, label in expected_items
                        if not bool(content_valid_map.get(key))
                    ]
                    detail = "Registered uploads still failing content checks: " + ", ".join(failing_labels) + "."
                checks.insert(
                    2,
                    {
                        "id": "registered-content",
                        "label": "Registered upload content checks",
                        "status": status,
                        "detail": detail,
                    },
                )
                for key, _, label in expected_items:
                    note = str(content_label_map.get(key, "")).lower()
                    if "score-like" in note:
                        warnings.append(
                            f"{label} is structurally valid but currently lacks score-like numeric properties."
                        )
    for check in checks:
        status = str(check.get("status", "missing"))
        label = str(check.get("label", "Unknown check"))
        if status == "missing":
            errors.append(f"{label} is missing.")
        elif status == "partial":
            warnings.append(f"{label} is partial.")
    if not bundled and boundary_exists and not boundary_geojson_valid:
        errors.append("Boundary GeoJSON content is not valid or does not contain any features.")
    warnings.append("Heat reduction, equity effects, and exhaustive-cost estimates remain incomplete until a validated city-specific benefit model exists.")
    return {
        "cityId": str(readiness.get("cityId", city_id)),
        "cityName": str(readiness.get("cityName", city_id)),
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "checks": checks,
    }


def _sanitize_filename(value: str | None) -> str:
    if not value:
        return "uploaded-boundary"
    stem = Path(value).stem.lower().strip()
    safe = re.sub(r"[^a-z0-9._-]+", "-", stem).strip("._-")
    return safe or "uploaded-boundary"


def _persist_uploaded_boundary(city_id: str, file_name: str | None, geojson_text: str | None) -> Path:
    if not geojson_text or not geojson_text.strip():
        raise HTTPException(status_code=400, detail="Upload boundary requires GeoJSON content.")
    if len(geojson_text.encode("utf-8")) > 8_000_000:
        raise HTTPException(status_code=413, detail="Uploaded boundary is larger than the 8 MB onboarding limit.")
    try:
        payload = json.loads(geojson_text)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Uploaded boundary must be valid GeoJSON JSON.") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Uploaded boundary must be a GeoJSON Feature or FeatureCollection.")
    geojson_type = payload.get("type")
    if geojson_type not in {"FeatureCollection", "Feature"}:
        raise HTTPException(status_code=400, detail="Uploaded boundary must be a GeoJSON Feature or FeatureCollection.")
    features = payload.get("features") if geojson_type == "FeatureCollection" else [payload]
    if not isinstance(features, list) or not features or len(features) > 100_000:
        raise HTTPException(status_code=400, detail="Uploaded boundary must contain between 1 and 100,000 features.")
    if any(not isinstance(feature, dict) or not isinstance(feature.get("geometry"), dict) for feature in features):
        raise HTTPException(status_code=400, detail="Every uploaded boundary feature must include a GeoJSON geometry.")
    allowed_geometry_types = {"Polygon", "MultiPolygon"}
    invalid_geometry = next(
        (
            feature.get("geometry", {}).get("type")
            for feature in features
            if feature.get("geometry", {}).get("type") not in allowed_geometry_types
        ),
        None,
    )
    if invalid_geometry is not None:
        raise HTTPException(status_code=400, detail="Boundary features must use Polygon or MultiPolygon geometry.")
    try:
        validate_boundary_bounds(city_id, payload)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    uploads_dir = _runtime_data_path("uploads")
    suffix = Path(file_name or "").suffix.lower()
    if suffix not in {".geojson", ".json"}:
        suffix = ".geojson"
    safe_name = _sanitize_filename(file_name)
    upload_path = uploads_dir / f"{safe_name}-{uuid4().hex}{suffix}"
    _save_text_file(upload_path, geojson_text)
    return upload_path


def _verify_city_path(raw_path: str | None) -> tuple[str | None, bool]:
    if raw_path is None:
        return None, False
    value = raw_path.strip()
    if not value:
        return None, False
    if value.startswith("~"):
        raise HTTPException(
            status_code=400,
            detail="Path must stay inside the repository root or workspace uploads directory; home-directory expansion is disallowed.",
        )

    repo_root = _repo_root().resolve()
    uploads_root = _runtime_data_path("uploads").resolve()
    raw_candidate = Path(value)
    resolved = raw_candidate.resolve() if raw_candidate.is_absolute() else (repo_root / raw_candidate).resolve()

    if not (resolved.is_relative_to(repo_root) or resolved.is_relative_to(uploads_root)):
        raise HTTPException(
            status_code=400,
            detail="Path traversal or external host path rejected; paths must resolve inside the repository or uploads directory.",
        )
    return str(resolved), resolved.exists()


def _safe_verify_city_path(raw_path: str | None) -> tuple[str | None, bool]:
    try:
        return _verify_city_path(raw_path)
    except HTTPException:
        return None, False


def _geojson_feature_quality(path: Path) -> dict[str, int | bool]:
    try:
        features = _load_geojson_features(path)
    except Exception:
        features = []
    feature_count = len(features)
    geometry_count = 0
    scored_feature_count = 0
    score_like_keys = {
        "score",
        "temp_c",
        "cheeger_score",
        "cooling_score",
        "resistance_score",
    }
    for feature in features:
        geometry = feature.get("geometry")
        if isinstance(geometry, dict) and _geometry_points(geometry):
            geometry_count += 1
        properties = feature.get("properties")
        if isinstance(properties, dict) and any(isinstance(properties.get(key), (int, float)) for key in score_like_keys):
            scored_feature_count += 1
    return {
        "featureCount": feature_count,
        "geometryCount": geometry_count,
        "scoredFeatureCount": scored_feature_count,
        "contentValid": feature_count > 0 and geometry_count > 0,
    }


def _json_payload_non_empty(path: Path) -> bool:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return False
    if isinstance(payload, dict):
        return len(payload) > 0
    if isinstance(payload, list):
        return len(payload) > 0
    return False


def _validate_registered_city_path(kind: str, raw_path: str | None) -> dict[str, object]:
    resolved_path, exists = _safe_verify_city_path(raw_path)
    if not resolved_path:
        return {
            "path": None,
            "exists": False,
            "contentValid": False,
            "label": "No path registered.",
        }

    path = Path(resolved_path)
    if not exists:
        return {
            "path": resolved_path,
            "exists": False,
            "contentValid": False,
            "label": "Path does not exist on disk.",
        }

    suffix = path.suffix.lower()
    if kind == "thermal":
        allowed = {".tif", ".tiff", ".csv", ".json", ".nc"}
        content_valid = False
        if path.is_dir():
            content_valid = any(
                child.is_file() and child.suffix.lower() in allowed
                for child in path.rglob("*")
            )
        elif suffix in {".tif", ".tiff", ".nc"}:
            content_valid = path.stat().st_size > 0
        elif suffix == ".csv":
            try:
                lines = [line for line in path.read_text(encoding="utf-8", errors="ignore").splitlines() if line.strip()]
            except Exception:
                lines = []
            content_valid = len(lines) >= 2
        elif suffix == ".json":
            content_valid = _json_payload_non_empty(path)
        elif suffix in allowed:
            content_valid = path.stat().st_size > 0
        label = (
            "Thermal input path looks plausible."
            if content_valid
            else "Thermal input path exists, but it does not look like a non-empty raster/table payload yet."
        )
        return {"path": resolved_path, "exists": True, "contentValid": content_valid, "label": label}

    if kind in {"bottleneck", "cooling"}:
        if suffix not in {".geojson", ".json"}:
            return {
                "path": resolved_path,
                "exists": True,
                "contentValid": False,
                "label": "Overlay path exists, but it is not a GeoJSON file.",
            }
        quality = _geojson_feature_quality(path)
        content_valid = bool(quality["contentValid"])
        feature_count = int(quality["featureCount"])
        geometry_count = int(quality["geometryCount"])
        scored_feature_count = int(quality["scoredFeatureCount"])
        if content_valid:
            label = (
                f"GeoJSON overlay with {feature_count} feature(s); {geometry_count} include usable geometry, "
                f"{scored_feature_count} include score-like properties."
            )
            if scored_feature_count == 0:
                label += " Overlay is structurally valid but lacks score-like numeric properties."
        else:
            label = "GeoJSON overlay file exists, but it does not contain valid features with usable geometry."
        return {"path": resolved_path, "exists": True, "contentValid": content_valid, "label": label}

    if kind == "artifact":
        if path.is_dir():
            content_valid = any(child.is_file() for child in path.rglob("*"))
            label = (
                "Artifact bundle path looks plausible."
                if content_valid
                else "Artifact bundle directory exists, but no files were found inside it."
            )
            return {"path": resolved_path, "exists": True, "contentValid": content_valid, "label": label}
        if suffix == ".json":
            content_valid = _json_payload_non_empty(path)
        elif suffix == ".geojson":
            quality = _geojson_feature_quality(path)
            content_valid = bool(quality["contentValid"])
        else:
            content_valid = suffix in {".zip", ".md", ".pdf"} and path.stat().st_size > 0
        label = (
            "Artifact bundle path looks plausible."
            if content_valid
            else "Artifact bundle path exists, but it does not look like a non-empty deliverable bundle."
        )
        return {"path": resolved_path, "exists": True, "contentValid": content_valid, "label": label}

    return {"path": resolved_path, "exists": True, "contentValid": True, "label": "Path exists."}


def _city_data_registration_payload(city_id: str) -> dict[str, object]:
    city = _CITY_STORE.get(city_id)
    if city is None:
        raise HTTPException(status_code=404, detail="City not found")
    thermal_check = _validate_registered_city_path("thermal", city.get("thermalInputsPath"))
    artifact_check = _validate_registered_city_path("artifact", city.get("artifactBundlePath"))
    bottleneck_check = _validate_registered_city_path("bottleneck", city.get("bottleneckOverlayPath"))
    cooling_check = _validate_registered_city_path("cooling", city.get("coolingOverlayPath"))
    return {
        "cityId": city_id,
        "thermalInputsRegistered": bool(city.get("thermalInputsRegistered")),
        "artifactBundleRegistered": bool(city.get("artifactBundleRegistered")),
        "bottleneckOverlayRegistered": bool(city.get("bottleneckOverlayRegistered")),
        "coolingOverlayRegistered": bool(city.get("coolingOverlayRegistered")),
        "thermalInputsPath": thermal_check["path"],
        "artifactBundlePath": artifact_check["path"],
        "bottleneckOverlayPath": bottleneck_check["path"],
        "coolingOverlayPath": cooling_check["path"],
        "verifiedPaths": {
            "thermalInputsPath": bool(thermal_check["exists"]),
            "artifactBundlePath": bool(artifact_check["exists"]),
            "bottleneckOverlayPath": bool(bottleneck_check["exists"]),
            "coolingOverlayPath": bool(cooling_check["exists"]),
        },
        "contentValid": {
            "thermalInputsPath": bool(thermal_check["contentValid"]),
            "artifactBundlePath": bool(artifact_check["contentValid"]),
            "bottleneckOverlayPath": bool(bottleneck_check["contentValid"]),
            "coolingOverlayPath": bool(cooling_check["contentValid"]),
        },
        "contentLabels": {
            "thermalInputsPath": str(thermal_check["label"]),
            "artifactBundlePath": str(artifact_check["label"]),
            "bottleneckOverlayPath": str(bottleneck_check["label"]),
            "coolingOverlayPath": str(cooling_check["label"]),
        },
    }


def _geometry_points(geometry: dict[str, object]) -> list[tuple[float, float]]:
    geom_type = geometry.get("type")
    coordinates = geometry.get("coordinates")
    points: list[tuple[float, float]] = []
    if geom_type == "Polygon" and coordinates:
        for ring in coordinates[:1]:
            points.extend((float(x), float(y)) for x, y in ring)
    elif geom_type == "MultiPolygon" and coordinates:
        for polygon in coordinates:
            if polygon:
                points.extend((float(x), float(y)) for x, y in polygon[0])
    return points


def _normalize_points(points: list[tuple[float, float]], bounds: tuple[float, float, float, float]) -> list[CityMapPoint]:
    min_x, min_y, max_x, max_y = bounds
    span_x = max_x - min_x or 1.0
    span_y = max_y - min_y or 1.0
    normalized = []
    for lon, lat in points:
        x = 10 + ((lon - min_x) / span_x) * 80
        y = 90 - ((lat - min_y) / span_y) * 80
        normalized.append(CityMapPoint(x=x, y=y))
    return normalized


def _collect_bounds(features: list[dict[str, object]]) -> tuple[float, float, float, float]:
    points: list[tuple[float, float]] = []
    for feature in features:
        geometry = feature.get("geometry")
        if isinstance(geometry, dict):
            points.extend(_geometry_points(geometry))
    if not points:
        return (-71.2, 42.2, -70.9, 42.5)
    xs = [x for x, _ in points]
    ys = [y for _, y in points]
    return (min(xs), min(ys), max(xs), max(ys))


def _overlay_response(features: list[dict[str, object]], score_key: str, score_label: str, bounds: tuple[float, float, float, float]) -> list[dict[str, object]]:
    overlays: list[dict[str, object]] = []
    for index, feature in enumerate(features):
        geometry = feature.get("geometry")
        properties = feature.get("properties", {})
        if not isinstance(geometry, dict) or not isinstance(properties, dict):
            continue
        points = _geometry_points(geometry)
        if not points:
            continue
        score = float(properties.get(score_key, 0.0) or 0.0)
        overlays.append(
            {
                "id": str(feature.get("id", index)),
                "name": f"{score_label} {score:.1f}",
                "description": f"Actual {score_label.lower()} feature exported by the pipeline.",
                "score": score,
                "scoreClass": str(properties.get(f"{score_key}_class", "Unknown")),
                "points": [point.model_dump() for point in _normalize_points(points, bounds)],
            }
        )
    overlays.sort(key=lambda item: item["score"], reverse=True)
    return overlays


def _spectral_highlights(features: list[dict[str, object]], value_key: str, label_prefix: str, description: str) -> list[SpectralHighlight]:
    highlights: list[SpectralHighlight] = []
    for index, feature in enumerate(features):
        properties = feature.get("properties", {})
        if not isinstance(properties, dict):
            continue
        value = float(properties.get(value_key, 0.0) or 0.0)
        label = f"{label_prefix} {index + 1}"
        highlights.append(SpectralHighlight(label=label, value=value, description=description))
    highlights.sort(key=lambda item: item.value, reverse=True)
    return highlights[:3]


def _cost_source_by_id(source_id: str) -> dict[str, object] | None:
    return cost_source_by_id(_COST_SOURCES, source_id)


def _allocation_summary(budget_usd: int, actions: list[dict[str, object]]) -> dict[str, object]:
    try:
        if not isinstance(actions, list):
            logger.warning(f"_allocation_summary: actions is not a list, got {type(actions)}")
            return {"totalAllocatedBudgetUsd": 0, "unallocatedBudgetUsd": budget_usd, "allocationCoveragePct": 0.0, "allocationMethod": "Error retrieving allocation"}
        return allocation_summary(
            budget_usd,
            actions,
            allocation_method_label="Inverse-rank benchmark-share allocation using repository comparative sources; not a validated procurement optimizer.",
        )
    except Exception as e:
        logger.error(f"Error calculating allocation summary for budget ${budget_usd}: {str(e)}", exc_info=True)
        return {"totalAllocatedBudgetUsd": 0, "unallocatedBudgetUsd": budget_usd, "allocationCoveragePct": 0.0, "allocationMethod": "Error retrieving allocation"}


def _evidence_summary(actions: list[dict[str, object]], evidence_context: dict[str, object] | None = None) -> dict[str, object]:
    try:
        if not isinstance(actions, list):
            logger.warning(f"_evidence_summary: actions is not a list, got {type(actions)}")
            return {"verifiedCount": 0, "rankingOnlyCount": 0, "benchmarkOnlyCount": 0, "readinessLabel": "No evidence", "explanation": "Could not analyze evidence"}
        return evidence_summary(actions, evidence_context=evidence_context)
    except Exception as e:
        logger.error(f"Error calculating evidence summary: {str(e)}", exc_info=True)
        return {"verifiedCount": 0, "rankingOnlyCount": 0, "benchmarkOnlyCount": 0, "readinessLabel": "No evidence", "explanation": "Could not analyze evidence"}


@lru_cache(maxsize=64)
def _recommendation_evidence_context(city_id: str) -> dict[str, object]:
    """Build the city-specific evidence gate used by every recommendation path."""
    city_key = normalize_city_key(city_id)
    contract = validate_city_onboarding(_repo_root(), city_key)
    profile = get_city_profile(city_key)
    # Recommendation metadata must not construct the multi-megabyte map. The
    # registered thermal-source manifest is the canonical lightweight source
    # for truth status and limitations and is required by the city contract.
    thermal_manifest_path = _repo_root() / "data" / "cities" / city_key / "metadata" / "thermal_sources.json"
    thermal_manifest = _load_json_file(thermal_manifest_path)
    registered_sources = [value for value in thermal_manifest.values() if isinstance(value, dict)] if isinstance(thermal_manifest, dict) else []
    primary_source = next((source for source in registered_sources if source.get("enabled") is not False), registered_sources[0] if registered_sources else {})
    truth_status = str(primary_source.get("truthStatus", "unknown"))
    limitations: list[str] = []
    for source in registered_sources:
        limitations.extend(str(item) for item in source.get("limitations", []) if isinstance(item, str))
    limitations.append("Ranked actions are planning proxies, not guaranteed temperature reductions, health outcomes, or approved projects.")
    return {
        "cityName": profile.name,
        "releaseStage": contract.get("releaseStage", "upload_first"),
        "evidenceScope": contract.get("evidenceScope", "upload_first"),
        "actionReadiness": bool(contract.get("capabilities", {}).get("actionReadiness")),
        "truthStatus": truth_status,
        "limitations": list(dict.fromkeys(limitations)),
    }


def _benchmark_summary(budget_usd: int, benchmark_cost: int | None) -> dict[str, object]:
    try:
        return benchmark_summary(
            budget_usd,
            benchmark_cost,
            benchmark_explanation="Coverage is measured against the repository's coarse whole-city benchmark, not a city-specific exhaustive mitigation estimate.",
        )
    except Exception as e:
        logger.error(f"Error calculating benchmark summary for budget ${budget_usd}: {str(e)}", exc_info=True)
        return {"budgetUsd": budget_usd, "benchmarkCostUsd": benchmark_cost, "benchmarkSharePct": 0.0, "benchmarkLabel": "Benchmark unavailable", "benchmarkExplanation": "Could not calculate benchmark"}


def _exhaustive_estimate_summary(actions: list[dict[str, object]]) -> dict[str, object]:
    try:
        if not isinstance(actions, list):
            logger.warning(f"_exhaustive_estimate_summary: actions is not a list, got {type(actions)}")
            return {"available": False, "coveragePct": 0.0, "estimatedCostUsd": 0}
        return exhaustive_estimate_summary(actions, _INTERVENTIONS)
    except Exception as e:
        logger.error(f"Error calculating exhaustive estimate summary: {str(e)}", exc_info=True)
        return {"available": False, "coveragePct": 0.0, "estimatedCostUsd": 0}


def _benchmark_scenario(
    city_id: str,
    budget_usd: int,
    *,
    label: str | None = None,
    preset_key: str | None = None,
    planning_mode: str = "best_under_budget",
) -> dict[str, object]:
    try:
        city_name = str(_CITY_STORE.get(city_id, {}).get("name", city_id.replace("-", " ").title()))
        normalized_planning_mode = normalize_planning_mode(planning_mode)
        return benchmark_scenario(
            city_id,
            city_name,
            budget_usd,
            _INTERVENTIONS,
            _COST_SOURCES,
            label=label,
            preset_key=preset_key,
            planning_mode=normalized_planning_mode,
            evidence_context=_recommendation_evidence_context(city_id),
        )
    except Exception as e:
        logger.error(f"Error creating benchmark scenario for {city_id} with budget ${budget_usd}: {str(e)}", exc_info=True)
        raise


_CITY_STORE = {
    profile.key: _profile_to_city_response(profile.to_dict())
    for profile in list_city_profiles()
}

_CITY_RUNTIME_PATH = _runtime_data_path("cities.json")
_SCENARIO_RUNTIME_PATH = _runtime_data_path("scenarios.json")
_RUN_RUNTIME_PATH = _runtime_data_path("runs.json")
_RUNTIME_DB_PATH = _runtime_data_path("urban_heat_runtime.sqlite3")
_LIVE_THERMAL_RUNTIME_PATH = _runtime_data_path("live_thermal_state.json")
_LIVE_THERMAL_CACHE_DIR = _runtime_data_path("live_thermal")
_LIVE_THERMAL_CACHE_DIR.mkdir(parents=True, exist_ok=True)
_RUNTIME_STATE_LOCK = threading.RLock()
_LIVE_THERMAL_STATE_LOCK = threading.Lock()
_LIVE_THERMAL_WORKERS: dict[str, threading.Event] = {}


def _load_live_thermal_runtime_state() -> dict[str, dict[str, object]]:
    payload = _load_json_file(_LIVE_THERMAL_RUNTIME_PATH)
    if not isinstance(payload, dict):
        return {}
    state: dict[str, dict[str, object]] = {}
    for city_id, value in payload.items():
        if isinstance(city_id, str) and isinstance(value, dict):
            state[city_id] = value
    return state


def _persist_live_thermal_runtime_state() -> None:
    with _LIVE_THERMAL_STATE_LOCK:
        _save_json_file(_LIVE_THERMAL_RUNTIME_PATH, _LIVE_THERMAL_STATE)


def _live_thermal_state(city_id: str) -> dict[str, object]:
    normalized = normalize_city_key(city_id)
    state = _LIVE_THERMAL_STATE.setdefault(
        normalized,
        {
            "status": "unavailable",
            "headline": "No live-source thermal adapter is configured for this city yet.",
            "detail": "This city currently uses bundled study layers only. Live ingestion has not been connected.",
            "providerTargets": [],
            "lastUpdated": None,
            "lastAttemptedAt": None,
            "latestSceneCapturedAt": None,
            "latestSourceLabel": None,
            "activeSourceCount": 0,
            "autoRefreshEnabled": False,
            "autoRefreshAvailable": False,
            "refreshIntervalSec": None,
            "cachePath": None,
            "usingBackupData": False,
            "backupAvailable": False,
        },
    )
    return state


def _load_live_thermal_config() -> dict[str, object]:
    payload = _load_json_file(_live_thermal_config_path())
    return payload if isinstance(payload, dict) else {}


def _city_live_thermal_config(city_id: str) -> dict[str, object] | None:
    payload = _load_live_thermal_config()
    cities = payload.get("cities")
    if not isinstance(cities, dict):
        return None
    city_config = cities.get(normalize_city_key(city_id))
    return city_config if isinstance(city_config, dict) else None


def _live_thermal_cache_path(city_id: str) -> Path:
    return _LIVE_THERMAL_CACHE_DIR / f"{normalize_city_key(city_id)}_thermal_sources.json"


def _extract_feature_temperatures(payload: dict[str, object]) -> list[float]:
    features = payload.get("features")
    if not isinstance(features, list):
        return []
    values: list[float] = []
    for feature in features:
        if not isinstance(feature, dict):
            continue
        properties = feature.get("properties")
        if not isinstance(properties, dict):
            continue
        temp = properties.get("temp_c")
        if isinstance(temp, (int, float)):
            values.append(float(temp))
    return values


def _dot_path_value(payload: object, path: str | None) -> object:
    if not path:
        return payload
    current = payload
    for part in path.split("."):
        if not isinstance(current, dict):
            return None
        current = current.get(part)
    return current


def _parse_iso_timestamp(value: object) -> datetime | None:
    if not isinstance(value, str):
        return None
    candidate = value.strip()
    if not candidate:
        return None
    try:
        return datetime.fromisoformat(candidate.replace("Z", "+00:00"))
    except ValueError:
        return None


def _normalize_live_thermal_source(raw: dict[str, object], adapter: dict[str, object]) -> dict[str, object]:
    source_id = str(raw.get("id") or adapter.get("id") or "live-source")
    surface_geojson = raw.get("surfaceGeojson")
    corridor_geojson = raw.get("corridorGeojson")
    bounds = raw.get("bounds")
    if not isinstance(surface_geojson, dict) or not isinstance(corridor_geojson, dict) or not isinstance(bounds, dict):
        raise ValueError(f"Live adapter for {source_id} must provide surfaceGeojson, corridorGeojson, and bounds.")
    temperatures = _extract_feature_temperatures(surface_geojson)
    mean_temp = sum(temperatures) / len(temperatures) if temperatures else 0.0
    min_temp = min(temperatures) if temperatures else 0.0
    max_temp = max(temperatures) if temperatures else 0.0
    variance = sum((value - mean_temp) ** 2 for value in temperatures) / len(temperatures) if temperatures else 0.0
    std_temp = variance ** 0.5
    threshold_temp = float(raw.get("thresholdTempC", adapter.get("thresholdTempC", mean_temp)))
    adapter_kind = raw.get("adapterKind") if isinstance(raw.get("adapterKind"), str) else adapter.get("adapterKind")
    scene_id = raw.get("sceneId") if isinstance(raw.get("sceneId"), str) else adapter.get("sceneId")
    captured_at = raw.get("capturedAt") if isinstance(raw.get("capturedAt"), str) else adapter.get("capturedAt")
    published_at = raw.get("publishedAt") if isinstance(raw.get("publishedAt"), str) else adapter.get("publishedAt")
    return {
        "id": source_id,
        "label": str(raw.get("label") or adapter.get("label") or source_id.upper()),
        "sourceName": str(raw.get("sourceName") or adapter.get("sourceName") or source_id.upper()),
        "provider": str(raw.get("provider") or adapter.get("provider") or "Configured live adapter"),
        "sensor": str(raw.get("sensor") or adapter.get("sensor") or source_id.upper()),
        "resolutionM": int(raw.get("resolutionM") or adapter.get("resolutionM") or 70),
        "meanTempC": float(raw.get("meanTempC", mean_temp)),
        "stdTempC": float(raw.get("stdTempC", std_temp)),
        "minTempC": float(raw.get("minTempC", min_temp)),
        "maxTempC": float(raw.get("maxTempC", max_temp)),
        "thresholdTempC": threshold_temp,
        "corridorQuantile": float(raw.get("corridorQuantile", adapter.get("corridorQuantile", 0.85))),
        "filePath": str(raw.get("filePath") or adapter.get("location") or "live"),
        "metadataPath": str(raw.get("metadataPath") or adapter.get("location") or "live"),
        "sceneId": scene_id,
        "capturedAt": captured_at,
        "publishedAt": published_at,
        "adapterKind": str(adapter_kind) if isinstance(adapter_kind, str) else None,
        "sourceMode": str(adapter.get("sourceMode") or "live"),
        "bounds": bounds,
        "surfaceGeojson": surface_geojson,
        "corridorGeojson": corridor_geojson,
    }


def _load_live_thermal_payload_from_location(location: str, mode: str, adapter: dict[str, object]) -> dict[str, object]:
    if mode == "file":
        path = Path(location)
        if not path.is_absolute():
            path = _repo_root() / location
        with path.open(encoding="utf-8") as handle:
            payload = json.load(handle)
    elif mode == "url":
        request = urllib.request.Request(location)
        headers = adapter.get("headers")
        if isinstance(headers, dict):
            for key, value in headers.items():
                if isinstance(key, str) and isinstance(value, str):
                    request.add_header(key, value)
        timeout_sec = float(adapter.get("timeoutSec") or 60)
        with urllib.request.urlopen(request, timeout=timeout_sec) as response:
            payload = json.loads(response.read().decode("utf-8"))
    else:
        raise ValueError(f"Unsupported live adapter mode: {mode}")
    payload = _dot_path_value(payload, adapter.get("responsePath") if isinstance(adapter.get("responsePath"), str) else None)
    if not isinstance(payload, dict):
        raise ValueError("Live adapter payload must be a JSON object.")
    return payload


def _fetch_live_thermal_sources(city_id: str) -> tuple[list[dict[str, object]], bool]:
    config = _city_live_thermal_config(city_id)
    if not config:
        raise ValueError("No live thermal configuration exists for this city.")
    adapters = config.get("adapters")
    if not isinstance(adapters, list) or not adapters:
        raise ValueError("Live thermal configuration has no adapters.")
    sources: list[dict[str, object]] = []
    used_backup = False
    for adapter in adapters:
        if not isinstance(adapter, dict):
            continue
        mode = str(adapter.get("mode", "file"))
        location = adapter.get("location")
        if not isinstance(location, str) or not location.strip():
            raise ValueError("Each live thermal adapter needs a location.")
        try:
            adapter["sourceMode"] = "live"
            payload = _load_live_thermal_payload_from_location(location, mode, adapter)
        except (ValueError, OSError, urllib.error.URLError, json.JSONDecodeError):
            backup_location = adapter.get("backupLocation")
            if not isinstance(backup_location, str) or not backup_location.strip():
                raise
            used_backup = True
            adapter["sourceMode"] = "backup"
            payload = _load_live_thermal_payload_from_location(backup_location, "file", adapter)
        sources.append(_normalize_live_thermal_source(payload, adapter))
    if not sources:
        raise ValueError("No live thermal sources could be loaded.")
    return sources, used_backup


def _summarize_live_thermal_sources(sources: list[dict[str, object]]) -> tuple[int, str | None, str | None]:
    latest_scene: datetime | None = None
    latest_source_label: str | None = None
    active_count = 0
    for source in sources:
        if not isinstance(source, dict):
            continue
        active_count += 1
        captured_at = _parse_iso_timestamp(source.get("capturedAt"))
        if captured_at is None:
            continue
        if latest_scene is None or captured_at > latest_scene:
            latest_scene = captured_at
            source_name = source.get("sourceName")
            latest_source_label = str(source_name) if isinstance(source_name, str) and source_name.strip() else None
    return active_count, latest_scene.isoformat() if latest_scene is not None else None, latest_source_label


def _merge_live_thermal_sources(payload: dict[str, object], city_id: str) -> dict[str, object]:
    state = _live_thermal_state(city_id)
    config = _city_live_thermal_config(city_id)
    cache_path_value = state.get("cachePath")
    if not isinstance(cache_path_value, str) or not cache_path_value:
        if isinstance(config, dict):
            state["providerTargets"] = [str(item) for item in config.get("providerTargets", []) if isinstance(item, str)]
            state["refreshIntervalSec"] = int(config.get("refreshIntervalSec", 900))
            state["autoRefreshAvailable"] = True
            state["backupAvailable"] = any(
                isinstance(adapter, dict) and isinstance(adapter.get("backupLocation"), str) and bool(str(adapter.get("backupLocation")).strip())
                for adapter in config.get("adapters", [])
            )
            if state.get("status") == "unavailable":
                state["status"] = "planned"
                state["headline"] = "Live thermal adapters are configured and ready."
                state["detail"] = "Auto-refresh can be enabled to keep city thermal layers updated from the configured live feeds."
        payload["liveThermalAdapter"] = {
            **payload.get("liveThermalAdapter", {}),
            "status": state.get("status", "unavailable"),
            "headline": state.get("headline", ""),
            "detail": state.get("detail", ""),
            "providerTargets": state.get("providerTargets", []),
            "lastUpdated": state.get("lastUpdated"),
            "lastAttemptedAt": state.get("lastAttemptedAt"),
            "latestSceneCapturedAt": state.get("latestSceneCapturedAt"),
            "latestSourceLabel": state.get("latestSourceLabel"),
            "activeSourceCount": int(state.get("activeSourceCount") or 0),
            "autoRefreshEnabled": bool(state.get("autoRefreshEnabled", False)),
            "autoRefreshAvailable": bool(state.get("autoRefreshAvailable", False)),
            "refreshIntervalSec": state.get("refreshIntervalSec"),
            "usingBackupData": bool(state.get("usingBackupData", False)),
            "backupAvailable": bool(state.get("backupAvailable", False)),
        }
        return payload
    cache_path = Path(cache_path_value)
    cache_payload = _load_json_file(cache_path)
    cached_sources = cache_payload if isinstance(cache_payload, list) else []

    def sanitize_source(source: dict[str, object]) -> dict[str, object]:
        sanitized = dict(source)
        for field in ("filePath", "metadataPath"):
            value = sanitized.get(field)
            if not isinstance(value, str) or not value.startswith("/"):
                continue
            path = Path(value)
            try:
                sanitized[field] = path.relative_to(_repo_root()).as_posix()
            except ValueError:
                # External live adapters may legitimately live outside the
                # repository, but their machine-local filesystem path must
                # never leak through the public city-map contract.
                sanitized[field] = path.name
        return sanitized

    cached_sources = [sanitize_source(source) for source in cached_sources if isinstance(source, dict)]
    
    # Safe tuple unpacking with error handling
    try:
        result = _summarize_live_thermal_sources(cached_sources)
        if isinstance(result, tuple) and len(result) == 3:
            active_source_count, latest_scene_captured_at, latest_source_label = result
        else:
            active_source_count, latest_scene_captured_at, latest_source_label = 0, None, None
    except Exception:
        active_source_count, latest_scene_captured_at, latest_source_label = 0, None, None
    
    if cached_sources:
        existing = payload.get("thermalSources")
        existing_sources = existing if isinstance(existing, list) else []
        merged_sources = [source for source in existing_sources if isinstance(source, dict)]
        live_ids = {str(source.get("id")) for source in cached_sources if isinstance(source, dict)}
        merged_sources = [source for source in merged_sources if str(source.get("id")) not in live_ids]
        merged_sources.extend([source for source in cached_sources if isinstance(source, dict)])
        payload["thermalSources"] = merged_sources
    payload["liveThermalAdapter"] = {
        **payload.get("liveThermalAdapter", {}),
        "status": state.get("status", "unavailable"),
        "headline": state.get("headline", ""),
        "detail": state.get("detail", ""),
        "providerTargets": state.get("providerTargets", []),
        "lastUpdated": state.get("lastUpdated"),
        "lastAttemptedAt": state.get("lastAttemptedAt"),
        "latestSceneCapturedAt": latest_scene_captured_at or state.get("latestSceneCapturedAt"),
        "latestSourceLabel": latest_source_label or state.get("latestSourceLabel"),
        "activeSourceCount": active_source_count or int(state.get("activeSourceCount") or 0),
        "autoRefreshEnabled": bool(state.get("autoRefreshEnabled", False)),
        "autoRefreshAvailable": bool(state.get("autoRefreshAvailable", False)),
        "refreshIntervalSec": state.get("refreshIntervalSec"),
        "usingBackupData": bool(state.get("usingBackupData", False)),
        "backupAvailable": bool(state.get("backupAvailable", False)),
    }
    return payload


def _refresh_live_thermal_once(city_id: str) -> dict[str, object]:
    normalized = normalize_city_key(city_id)
    config = _city_live_thermal_config(normalized)
    state = _live_thermal_state(normalized)
    state["lastAttemptedAt"] = utc_now()
    if not config:
        state["status"] = "unavailable"
        state["headline"] = "No live-source thermal adapter is configured for this city yet."
        state["detail"] = "Add a live thermal adapter config before enabling async refresh."
        state["providerTargets"] = []
        state["autoRefreshAvailable"] = False
        state["backupAvailable"] = False
        state["usingBackupData"] = False
        _persist_live_thermal_runtime_state()
        return state
    state["providerTargets"] = [str(item) for item in config.get("providerTargets", []) if isinstance(item, str)]
    state["refreshIntervalSec"] = int(config.get("refreshIntervalSec", 900))
    state["autoRefreshAvailable"] = True
    state["backupAvailable"] = any(
        isinstance(adapter, dict) and isinstance(adapter.get("backupLocation"), str) and bool(str(adapter.get("backupLocation")).strip())
        for adapter in config.get("adapters", [])
    )
    state["status"] = "refreshing"
    state["headline"] = "Refreshing live thermal sources in the background."
    state["detail"] = "The API is fetching the configured Landsat and ECOSTRESS adapter payloads."
    _persist_live_thermal_runtime_state()
    try:
        fetch_result = _safe_unpack_tuple(_fetch_live_thermal_sources(normalized), 2, [[], False])
        sources, used_backup = fetch_result[0], fetch_result[1]
        cache_path = _live_thermal_cache_path(normalized)
        _save_json_file(cache_path, sources)
        active_source_count, latest_scene_captured_at, latest_source_label = _summarize_live_thermal_sources(sources)
        state["cachePath"] = str(cache_path)
        state["usingBackupData"] = used_backup
        if used_backup:
            state["status"] = "backup"
            state["headline"] = "Live thermal refresh is offline, so cached fallback data is being used."
            state["detail"] = "The atlas is rendering cached fallback thermal payloads until the live adapters become reachable again."
        else:
            state["status"] = "configured"
            state["headline"] = "Live thermal sources are configured and the latest adapter payload is loaded."
            state["detail"] = "Configured live thermal adapters are being used to update the atlas asynchronously when enabled."
        state["lastUpdated"] = utc_now()
        state["activeSourceCount"] = active_source_count
        state["latestSceneCapturedAt"] = latest_scene_captured_at
        state["latestSourceLabel"] = latest_source_label
    except (ValueError, OSError, urllib.error.URLError, json.JSONDecodeError) as exc:
        backup_sources: list[dict[str, object]] = []
        backup_used = False
        for adapter in config.get("adapters", []):
            if not isinstance(adapter, dict):
                continue
            backup_location = adapter.get("backupLocation")
            if not isinstance(backup_location, str) or not backup_location.strip():
                continue
            try:
                adapter["sourceMode"] = "backup"
                payload = _load_live_thermal_payload_from_location(backup_location, "file", adapter)
                backup_sources.append(_normalize_live_thermal_source(payload, adapter))
                backup_used = True
            except (ValueError, OSError, urllib.error.URLError, json.JSONDecodeError):
                continue
        if backup_used:
            cache_path = _live_thermal_cache_path(normalized)
            _save_json_file(cache_path, backup_sources)
            active_source_count, latest_scene_captured_at, latest_source_label = _summarize_live_thermal_sources(backup_sources)
            state["cachePath"] = str(cache_path)
            state["status"] = "backup"
            state["headline"] = "Live thermal refresh is offline, so cached fallback data is being used."
            state["detail"] = f"Live refresh failed with: {exc}. The atlas is rendering cached fallback thermal payloads until the live adapters become reachable again."
            state["usingBackupData"] = True
            state["lastUpdated"] = utc_now()
            state["activeSourceCount"] = active_source_count
            state["latestSceneCapturedAt"] = latest_scene_captured_at
            state["latestSourceLabel"] = latest_source_label
        else:
            state["status"] = "error"
            state["headline"] = "Live thermal refresh failed."
            state["detail"] = str(exc)
            state["usingBackupData"] = False
    _persist_live_thermal_runtime_state()
    return state


def _live_thermal_worker(city_id: str, stop_event: threading.Event) -> None:
    normalized = normalize_city_key(city_id)
    while not stop_event.is_set():
        state = _refresh_live_thermal_once(normalized)
        interval = int(state.get("refreshIntervalSec") or 900)
        for _ in range(max(1, interval)):
            if stop_event.is_set():
                break
            time.sleep(1)


def _start_live_thermal_worker(city_id: str) -> None:
    if is_serverless_runtime():
        # The caller performs one explicit refresh. A serverless function cannot
        # promise to keep an interval worker alive after the response finishes.
        return
    normalized = normalize_city_key(city_id)
    if normalized in _LIVE_THERMAL_WORKERS:
        return
    stop_event = threading.Event()
    _LIVE_THERMAL_WORKERS[normalized] = stop_event
    thread = threading.Thread(target=_live_thermal_worker, args=(normalized, stop_event), daemon=True)
    thread.start()


def _stop_live_thermal_worker(city_id: str) -> None:
    normalized = normalize_city_key(city_id)
    stop_event = _LIVE_THERMAL_WORKERS.pop(normalized, None)
    if stop_event is not None:
        stop_event.set()


def _resume_live_thermal_workers() -> None:
    for city_id, state in _LIVE_THERMAL_STATE.items():
        if not isinstance(state, dict):
            continue
        if bool(state.get("autoRefreshEnabled")):
            _start_live_thermal_worker(city_id)


def _db_connect() -> sqlite3.Connection:
    connection = sqlite3.connect(_RUNTIME_DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def _init_runtime_db() -> None:
    with _db_connect() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS runtime_cities (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS runtime_scenarios (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS runtime_runs (
                id TEXT PRIMARY KEY,
                payload TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )


def _runtime_table_count(table_name: str) -> int:
    with _db_connect() as connection:
        row = connection.execute(f"SELECT COUNT(*) AS count FROM {table_name}").fetchone()
    return int(row["count"]) if row else 0


def _migrate_json_runtime(table_name: str, path: Path, *, ordered: bool) -> None:
    if _runtime_table_count(table_name) > 0:
        return
    payload = _load_json_file(path)
    if not isinstance(payload, list):
        return
    records = [item for item in payload if isinstance(item, dict) and item.get("id")]
    if not records:
        return
    _persist_runtime_table(table_name, records, ordered=ordered)


def _load_runtime_table(table_name: str, *, ordered: bool) -> list[dict[str, object]]:
    order_by = "updated_at DESC, id ASC" if ordered else "id ASC"
    with _db_connect() as connection:
        rows = connection.execute(f"SELECT payload FROM {table_name} ORDER BY {order_by}").fetchall()
    records: list[dict[str, object]] = []
    for row in rows:
        try:
            payload = json.loads(str(row["payload"]))
        except json.JSONDecodeError:
            continue
        if isinstance(payload, dict):
            records.append(payload)
    return records


def _persist_runtime_table(table_name: str, records: list[dict[str, object]], *, ordered: bool) -> None:
    serialized_rows = []
    for index, record in enumerate(records):
        updated_at = str(record.get("updatedAt") or utc_now())
        sort_stamp = f"{updated_at}-{index:08d}" if ordered else updated_at
        serialized_rows.append((str(record["id"]), json.dumps(record), sort_stamp))
    with _db_connect() as connection:
        connection.execute(f"DELETE FROM {table_name}")
        connection.executemany(
            f"INSERT INTO {table_name} (id, payload, updated_at) VALUES (?, ?, ?)",
            serialized_rows,
        )


def _load_runtime_cities() -> dict[str, dict[str, object]]:
    _migrate_json_runtime("runtime_cities", _CITY_RUNTIME_PATH, ordered=False)
    payload = _load_runtime_table("runtime_cities", ordered=False)
    cities: dict[str, dict[str, object]] = {}
    for item in payload:
        if item.get("id"):
            record = dict(item)
            city_id = normalize_city_key(str(item["id"]))
            # Runtime onboarding metadata is enrichment only. It must never
            # downgrade a catalog city that is already a registered package.
            if is_bundled_city(city_id):
                record["id"] = city_id
                record["status"] = "Ready"
                record["bundled"] = True
            record.setdefault("planningCostMultiplier", float(record.get("planningCostMultiplier", 1.0) or 1.0))
            cities[city_id] = record
    return cities


def _load_runtime_runs() -> list[dict[str, object]]:
    _migrate_json_runtime("runtime_runs", _RUN_RUNTIME_PATH, ordered=True)
    return _load_runtime_table("runtime_runs", ordered=True)


def _load_runtime_scenarios() -> list[dict[str, object]]:
    _migrate_json_runtime("runtime_scenarios", _SCENARIO_RUNTIME_PATH, ordered=True)
    payload = _load_runtime_table("runtime_scenarios", ordered=True)
    records: list[dict[str, object]] = []
    for item in payload:
        record = dict(item)
        actions: list[dict[str, object]] = []
        for action in record.get("recommendedActions", []):
            if not isinstance(action, dict):
                continue
            normalized = dict(action)
            normalized.setdefault("allocatedBudgetUsd", None)
            normalized.setdefault("allocationBasis", "legacy scenario without budget allocation detail")
            actions.append(normalized)
        record["recommendedActions"] = actions
        budget_usd = int(record.get("budgetUsd", 0) or 0)
        record["planningMode"] = normalize_planning_mode(str(record.get("planningMode", "benchmark_share")))
        record.setdefault("allocationSummary", _allocation_summary(budget_usd, actions))
        record.setdefault("evidenceSummary", _evidence_summary(actions))
        record.setdefault("exhaustiveEstimateSummary", _exhaustive_estimate_summary(actions))
        benchmark_cost = None
        benchmark = _cost_source_by_id("la-cool-communities-1997")
        if isinstance(benchmark, dict) and benchmark.get("estimatedCostUsd"):
            benchmark_cost = int(benchmark.get("estimatedCostUsd", 0))
        record.setdefault("benchmarkSummary", _benchmark_summary(budget_usd, benchmark_cost))
        records.append(record)
    existing_ids = {str(record.get("id")) for record in records}
    fixture_payload = _load_json_file(_repo_data_path("scenario_fixtures.json"))
    fixture_records = fixture_payload.get("scenarios", []) if isinstance(fixture_payload, dict) else []
    seeded_records: list[dict[str, object]] = []
    for fixture in fixture_records:
        if not isinstance(fixture, dict) or not fixture.get("id") or str(fixture["id"]) in existing_ids:
            continue
        try:
            seeded = _benchmark_scenario(
                str(fixture.get("cityId", "custom")),
                int(fixture.get("budgetUsd", 0) or 0),
                label=str(fixture.get("label")) if fixture.get("label") else None,
                preset_key=str(fixture.get("presetKey")) if fixture.get("presetKey") else None,
                planning_mode=str(fixture.get("planningMode", "best_under_budget")),
            )
            seeded["id"] = str(fixture["id"])
            seeded_records.append(seeded)
        except Exception as e:
            logger.error(f"Error seeding fixture scenario {fixture.get('id')}: {str(e)}", exc_info=True)
            continue
    if seeded_records:
        records.extend(seeded_records)
        _persist_runtime_table("runtime_scenarios", records, ordered=True)
    return records


def _persist_runtime_cities() -> None:
    with _RUNTIME_STATE_LOCK:
        _persist_runtime_table("runtime_cities", list(_CITY_STORE.values()), ordered=False)
        _save_json_file(_CITY_RUNTIME_PATH, list(_CITY_STORE.values()))


def _persist_runtime_runs() -> None:
    with _RUNTIME_STATE_LOCK:
        _persist_runtime_table("runtime_runs", _RUN_STORE, ordered=True)
        _save_json_file(_RUN_RUNTIME_PATH, _RUN_STORE)


def _persist_runtime_scenarios() -> None:
    with _RUNTIME_STATE_LOCK:
        _persist_runtime_table("runtime_scenarios", _SCENARIO_STORE, ordered=True)
        _save_json_file(_SCENARIO_RUNTIME_PATH, _SCENARIO_STORE)


_init_runtime_db()
_CITY_STORE.update(_load_runtime_cities())
_COST_SOURCES = _load_cost_sources()
_INTERVENTIONS = _load_interventions()
_SCENARIO_STORE: list[dict[str, object]] = _load_runtime_scenarios()
_RUN_STORE: list[dict[str, object]] = _load_runtime_runs()
_LIVE_THERMAL_STATE: dict[str, dict[str, object]] = _load_live_thermal_runtime_state()


# Initialize clean architecture services via DI container
_CITY_SERVICE = create_city_service(city_store=_CITY_STORE)
_RUN_SERVICE = create_run_service(run_store=_RUN_STORE)


def _process_run_execution_job(payload: dict[str, object]) -> None:
    run_id = str(payload.get("runId") or "")
    city_id = str(payload.get("cityId") or "")
    scenario = str(payload.get("scenario") or "")
    if not run_id:
        return

    with _RUNTIME_STATE_LOCK:
        record = next((item for item in _RUN_STORE if str(item.get("id")) == run_id), None)
        if record is None:
            return
        now = utc_now()
        record["status"] = "running"
        record["progress"] = 20
        record["updatedAt"] = now
        logs = list(record.get("logs", []))
        logs.append(f"[{now}] Worker started real spectral/graph evaluation for city={city_id}, scenario='{scenario}'.")
        record["logs"] = logs
        _persist_runtime_runs()

    run_dir = _runtime_data_path("runs") / _sanitize_filename(run_id)
    run_dir.mkdir(parents=True, exist_ok=True)
    city_key = normalize_city_key(city_id)
    city_name = str(_CITY_STORE.get(city_key, {}).get("name", get_city_profile(city_key).name))

    readiness = _planning_readiness(city_key)
    map_data = city_map_payload(city_key)
    thermal_sources = map_data.get("thermalSources", []) if isinstance(map_data, dict) else []

    # Real bounded graph computation on available thermal surface or baseline robustness graph
    spectral_summary: dict[str, object] = {}
    if isinstance(thermal_sources, list) and thermal_sources:
        first_src = thermal_sources[0]
        feats = first_src.get("surfaceGeojson", {}).get("features", []) if isinstance(first_src, dict) else []
        temps = [float(ft.get("properties", {}).get("temp_c", 0.0)) for ft in feats if isinstance(ft, dict)]
        if len(temps) >= 4:
            side = max(2, min(8, int(len(temps) ** 0.5)))
            grid = np.array(temps[: side * side], dtype=float).reshape((side, side))
            norm_grid = (grid - np.min(grid)) / max(1e-6, float(np.max(grid) - np.min(grid)))
            graph, _ = build_weighted_grid(norm_grid, connect8=True, alpha=2.5)
            if graph.number_of_nodes() >= 2 and nx.is_connected(graph):
                lam2, fiedler, nodes, deg = lambda2_and_fiedler(graph)
                phi, cut = sweep_conductance(graph, fiedler, nodes, deg)
                spectral_summary = {
                    "source": first_src.get("id"),
                    "gridShape": [side, side],
                    "lambda2": round(float(lam2), 6),
                    "conductancePhi": round(float(phi), 6),
                    "cutCardinality": len(cut),
                }

    scenario_snapshot = _benchmark_scenario(city_key, 250_000, planning_mode="best_under_budget")
    summary_file = f"{city_key}-analysis-summary.json"
    validation_file = f"{city_key}-config-validation.json"
    report_file = f"{city_key}-spectral-run-report.json"

    (run_dir / summary_file).write_text(
        json.dumps(
            {
                "runId": run_id,
                "cityId": city_key,
                "cityName": city_name,
                "scenario": scenario,
                "generatedAt": utc_now(),
                "spectralSummary": spectral_summary,
                "scenarioBaseline": {
                    "budgetUsd": scenario_snapshot["budgetUsd"],
                    "actionCount": len(scenario_snapshot["recommendedActions"]),
                    "allocationSummary": scenario_snapshot["allocationSummary"],
                },
            },
            indent=2,
        ),
        encoding="utf-8",
    )
    (run_dir / validation_file).write_text(json.dumps(readiness, indent=2), encoding="utf-8")
    (run_dir / report_file).write_text(
        json.dumps(
            {
                "runId": run_id,
                "cityId": city_key,
                "heatOverlayCount": len(map_data.get("heatZones", [])) if isinstance(map_data, dict) else 0,
                "coolingOverlayCount": len(map_data.get("accessZones", [])) if isinstance(map_data, dict) else 0,
                "spectralSummary": spectral_summary,
            },
            indent=2,
        ),
        encoding="utf-8",
    )

    with _RUNTIME_STATE_LOCK:
        record = next((item for item in _RUN_STORE if str(item.get("id")) == run_id), None)
        if record is None:
            return
        now = utc_now()
        record["status"] = "succeeded"
        record["progress"] = 100
        record["updatedAt"] = now
        record["outputs"] = [summary_file, validation_file, report_file]
        logs = list(record.get("logs", []))
        logs.append(f"[{now}] Computed spectral & readiness checks for {city_name}.")
        logs.append(f"[{now}] Persisted real run artifacts under runs/{_sanitize_filename(run_id)}/.")
        record["logs"] = logs
        _persist_runtime_runs()


_RUN_QUEUE = DurableRunQueue(_RUNTIME_DB_PATH, _process_run_execution_job)


def _enqueue_run_execution_job(run_id: str, city_id: str, scenario: str) -> str:
    if is_serverless_runtime():
        # This is a deliberately small demonstration workflow. Running it in
        # the request keeps the visible state truthful on a host that has no
        # durable worker process. Production-scale jobs need an external queue.
        _process_run_execution_job({"runId": run_id, "cityId": city_id, "scenario": scenario})
        return f"inline-{uuid4().hex[:16]}"
    return _RUN_QUEUE.enqueue(
        job_type="run-execution",
        payload={
            "runId": run_id,
            "cityId": city_id,
            "scenario": scenario,
        },
        created_at=utc_now(),
    )


class CityOnboardingRequest(BaseModel):
    city_id: str | None = Field(default=None, alias="cityId")
    name: str = Field(default="Custom City")
    region: str = Field(default="Unknown")
    population: str = Field(default="Unknown")
    boundary_source: str = Field(default="upload", alias="boundarySource")
    boundary_path: str | None = Field(default=None, alias="boundaryPath")
    boundary_file_name: str | None = Field(default=None, alias="boundaryFileName")
    boundary_geojson_text: str | None = Field(default=None, alias="boundaryGeojsonText")
    notes: str = Field(default="", alias="notes")
    jurisdiction_id: str | None = Field(default=None, alias="jurisdictionId")
    jurisdiction_type: str | None = Field(default=None, alias="jurisdictionType")


app.include_router(
    create_system_router(
        app_started_at=APP_STARTED_AT,
        utc_now=utc_now,
        access_control=_ACCESS_CONTROL,
        workspace_id_from_request=_workspace_id_from_request,
        health_monitor=_HEALTH_MONITOR,
    )
)

app.include_router(sensor_validation_router)
app.include_router(spectral_filter_router)


@app.get("/api/v1/cities", response_model=dict[str, list[CityProfileResponse]])
async def cities():
    try:
        result = []
        for city in _CITY_STORE.values():
            try:
                city_id = normalize_city_key(str(city.get("id", "custom")))
                canonical = _profile_to_city_response(city)
                # Preserve runtime-enriched text, but make readiness canonical.
                canonical.update({key: value for key, value in city.items() if key in {"name", "region", "population", "description"}})
                canonical["id"] = city_id
                canonical["status"] = "Ready" if is_bundled_city(city_id) else "Validated review" if city_release_stage(city_id) == "validated_review" else str(city.get("status", "Research"))
                canonical["bundled"] = is_bundled_city(city_id)
                canonical["releaseStage"] = city_release_stage(city_id)
                canonical["reviewCandidateAvailable"] = city_release_stage(city_id) == "validated_review"
                result.append(CityProfileResponse.model_validate(canonical))
            except Exception as e:
                logger.warning(f"Error validating city {city.get('id')}: {str(e)}")
                continue
        if not result:
            # An empty catalog is a deployment/configuration failure, never a
            # valid public response. Returning 503 makes the browser use its
            # generated canonical catalog fallback and makes monitoring catch
            # the broken runtime instead of presenting "0 cities".
            logger.error("Canonical city catalog produced zero valid city records")
            raise HTTPException(status_code=503, detail="City catalog unavailable")
        return {"cities": result}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error retrieving cities list: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving cities")


@app.get("/api/v1/city-experiences", response_model=list[CityExperienceResponse])
async def city_experiences():
    try:
        result = []
        for city_id in _CITY_STORE.keys():
            try:
                payload = city_experience_payload(city_id)
                result.append(CityExperienceResponse.model_validate(payload))
            except Exception as e:
                logger.warning(f"Error retrieving experience for city {city_id}: {str(e)}")
                continue
        return result
    except Exception as e:
        logger.error(f"Error retrieving city experiences: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving city experiences")


@app.get("/api/v1/bundled-packages", response_model=list[BundledPackageResponse])
async def bundled_packages():
    try:
        result = []
        for package_id in bundled_package_specs().keys():
            try:
                payload = bundled_package_payload(package_id)
                if payload is not None:
                    result.append(BundledPackageResponse.model_validate(payload))
            except Exception as e:
                logger.warning(f"Error retrieving bundled package {package_id}: {str(e)}")
                continue
        return result
    except Exception as e:
        logger.error(f"Error retrieving bundled packages: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving bundled packages")


@app.get("/api/v1/bundled-packages/{package_id}", response_model=BundledPackageResponse)
async def bundled_package_detail(package_id: str):
    try:
        payload = bundled_package_payload(package_id)
        if payload is None:
            raise HTTPException(status_code=404, detail="Bundled package not found")
        return BundledPackageResponse.model_validate(payload)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error retrieving bundled package {package_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving bundled package")


@app.get("/api/v1/bundled-packages/{package_id}/validate", response_model=PackageValidationResponse)
async def bundled_package_validate(package_id: str):
    try:
        return PackageValidationResponse.model_validate(validate_bundled_package(_repo_root(), package_id))
    except Exception as e:
        logger.error(f"Error validating bundled package {package_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error validating bundled package")


@app.get("/api/v1/cities/{city_id}/experience", response_model=CityExperienceResponse)
async def city_experience(city_id: str):
    try:
        return CityExperienceResponse.model_validate(city_experience_payload(city_id))
    except Exception as e:
        logger.error(f"Error retrieving experience for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving city experience")


@app.get("/api/v1/cities/{city_id}/onboarding-contract")
async def city_onboarding_contract(city_id: str):
    """Return the executable readiness contract used before adding local data."""
    try:
        return validate_city_onboarding(_repo_root(), city_id, _CITY_STORE.get(normalize_city_key(city_id)))
    except Exception as e:
        logger.error(f"Error validating city onboarding contract for {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error validating city onboarding contract")


@app.get("/api/v1/cities/{city_id}", response_model=CityProfileResponse)
async def city_detail(city_id: str):
    try:
        city = _CITY_STORE.get(city_id)
        if city is None:
            return CityProfileResponse(
                id=city_id,
                name=city_id.replace("-", " ").title(),
                region="Unknown",
                population="Unknown",
                status="Research",
                baselineTempC=32.0,
                canopyCoverage="Unknown",
                planningCostMultiplier=1.0,
                description="City not found in registry.",
            )
        canonical = _profile_to_city_response(city)
        canonical.update({key: value for key, value in city.items() if key in {"name", "region", "population", "description"}})
        canonical["id"] = normalize_city_key(city_id)
        canonical["status"] = "Ready" if is_bundled_city(city_id) else "Validated review" if city_release_stage(city_id) == "validated_review" else str(city.get("status", "Research"))
        canonical["bundled"] = is_bundled_city(city_id)
        canonical["releaseStage"] = city_release_stage(city_id)
        canonical["reviewCandidateAvailable"] = city_release_stage(city_id) == "validated_review"
        return CityProfileResponse.model_validate(canonical)
    except Exception as e:
        logger.error(f"Error retrieving city detail for {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving city detail")


@app.get("/api/v1/address-advice/cities/{city_id}", response_model=AddressAdviceContextResponse)
async def address_advice_context(city_id: str):
    """Return city-wide, non-personal evidence context for the address-plan UI.

    This endpoint deliberately accepts no address, coordinates, or place label.
    A future consented geocoder can be introduced behind a separate adapter only
    after the address-level evidence gate and privacy review are complete.
    """
    try:
        city = _CITY_STORE.get(city_id)
        if city is None:
            return AddressAdviceContextResponse(
                cityId=city_id,
                cityName=city_id.replace("-", " ").title(),
                status="unavailable",
                coverage="No supported address-plan study coverage is registered for this city.",
                analysisScale="Not available",
                spectralStatus="not_available",
                spectralDetail="A location-level spectral result cannot be shown without supported city coverage and the documented evidence checks.",
                layers=[],
                limits=[
                    "No place, address, or coordinate was received by this endpoint.",
                    "The platform does not infer personal heat risk or property conditions.",
                ],
                generatedAt=utc_now(),
            )

        map_payload = city_map_payload(city_id)
        thermal_sources = map_payload.get("thermalSources", [])
        layers: list[AddressAdviceLayerResponse] = [
            AddressAdviceLayerResponse(
                label="Municipal study boundary",
                status="available" if bool(map_payload.get("boundaryGeojson")) else "limited",
                detail="City-wide study context only; it does not confirm a submitted address or parcel.",
                sourceName="Workspace boundary GeoJSON",
                provider="Urban Heat Democratization study bundle",
            ),
            AddressAdviceLayerResponse(
                label="Cheeger bottleneck overlay",
                status="available" if bool(map_payload.get("heatGeojson")) else "limited",
                detail="A derived neighborhood-scale graph layer used for investigation, not a property score.",
                sourceName="Spectral pipeline GeoJSON export",
                provider="Urban Heat Democratization study bundle",
            ),
            AddressAdviceLayerResponse(
                label="Cooling-access constraint surface",
                status="available" if bool(map_payload.get("accessGeojson")) else "limited",
                detail="A derived modeled-access layer; it does not measure a person's access to cooling.",
                sourceName="Spectral pipeline GeoJSON export",
                provider="Urban Heat Democratization study bundle",
            ),
        ]
        layers.extend(
            AddressAdviceLayerResponse(
                label=str(source.get("label", "Thermal study surface")),
                status="available",
                detail=f"{source.get('sourceName', 'Source-backed')} study artifact; not live telemetry or an address-level observation.",
                sourceName=str(source.get("sourceName", "Thermal study artifact")),
                provider=str(source.get("provider", "Unknown")),
                resolutionM=int(source["resolutionM"]) if isinstance(source.get("resolutionM"), int) and source["resolutionM"] > 0 else None,
                artifactUrl=str(source["filePath"]) if isinstance(source.get("filePath"), str) else None,
            )
            for source in thermal_sources
            if isinstance(source, dict)
        )
        return AddressAdviceContextResponse(
            cityId=city_id,
            cityName=str(city["name"]),
            status="available" if is_bundled_city(city_id) else "limited",
            coverage="Bundled city-wide study coverage. The entered place remains in the browser and is not matched to these layers.",
            analysisScale="City-wide and neighborhood-scale study layers; not parcel scale.",
            spectralStatus="not_available",
            spectralDetail="The current app has no consented geocoder, rounded-location analysis service, or address-level sensitivity evaluation. For that reason, it does not produce a spectral result for a place label.",
            layers=layers,
            limits=[
                "No address, coordinate, or place label is sent to this endpoint.",
                "Thermal study surfaces are not live conditions and do not measure indoor temperature.",
                "A future address-level result requires supported coverage, quality checks, graph connectivity, and sensitivity review.",
            ],
            generatedAt=utc_now(),
        )
    except Exception as e:
        logger.error(f"Error retrieving address advice context for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving address advice context")


@app.get("/api/v1/mitigation-lab/baselines/boston-study", response_model=MitigationLabBaselineResponse)
async def mitigation_lab_boston_compatibility_baseline():
    """Compatibility alias for older clients; the implementation is generic."""
    return MitigationLabBaselineResponse.model_validate(_mitigation_lab_baseline("boston"))


@app.get("/api/v1/mitigation-lab/baselines/{city_id}", response_model=MitigationLabBaselineResponse)
async def mitigation_lab_baseline(city_id: str):
    try:
        return MitigationLabBaselineResponse.model_validate(_mitigation_lab_baseline(city_id))
    except Exception as e:
        logger.error(f"Error fetching mitigation lab baseline for {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving mitigation lab baseline")


@app.get("/api/v1/mitigation-lab/graph-baseline", response_model=MitigationLabGraphBaselineResponse)
async def mitigation_lab_graph_baseline():
    try:
        return MitigationLabGraphBaselineResponse.model_validate(_mitigation_lab_graph_baseline())
    except Exception as e:
        logger.error(f"Error fetching mitigation lab graph baseline: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving graph baseline")


@app.get("/api/v1/mitigation-lab/graph-delta/preview", response_model=MitigationLabGraphDeltaResponse)
async def preview_mitigation_lab_graph_delta(
    redundant_links: Annotated[int, Query(alias="redundantLinks", ge=0, le=3)] = 0,
):
    """Return a bounded, deterministic graph comparison without persistence."""
    return MitigationLabGraphDeltaResponse.model_validate(_mitigation_lab_graph_delta(redundant_links))


@app.post("/api/v1/mitigation-lab/graph-delta", response_model=MitigationLabGraphDeltaResponse)
async def mitigation_lab_graph_delta(request: MitigationLabGraphDeltaRequest):
    try:
        return MitigationLabGraphDeltaResponse.model_validate(_mitigation_lab_graph_delta(request.redundantLinks))
    except Exception as e:
        logger.error(f"Error computing mitigation lab graph delta: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error computing graph delta")


@app.get("/api/v1/mitigation-lab/calibration-gate", response_model=MitigationCalibrationGateResponse)
async def mitigation_lab_calibration_gate():
    return MitigationCalibrationGateResponse(
        enabled=False,
        evidenceState="planning",
        requirements=[
            "Registered outcome, intervention geometry, comparison areas, inclusion rules, and analysis plan.",
            "Comparable baseline and follow-up observations with documented weather and sensor controls.",
            "A credible counterfactual design with diagnostics, uncertainty, robustness, and placebo results.",
            "Data retention, governance, partner approval, and public communication review.",
        ],
        reason="Calibrated local-study output is intentionally disabled until every Impact Evidence Protocol requirement is met.",
    )


@app.get("/api/v1/cities/{city_id}/map", response_model=None)
async def city_map(city_id: str):
    try:
        payload = await run_in_threadpool(city_map_payload, city_id)
        merged = _merge_live_thermal_sources(payload, city_id)
        # City map payloads can contain thousands of GeoJSON features. FastAPI's
        # response-model validation walks every coordinate and property on the
        # event loop, blocking unrelated requests for several seconds. The
        # canonical loader already validates and normalizes this contract, so
        # serialize it once here without a second recursive Pydantic pass.
        return Response(
            content=json.dumps(merged, separators=(",", ":"), ensure_ascii=False),
            media_type="application/json",
            headers={"Cache-Control": "public, max-age=60, stale-while-revalidate=300"},
        )
    except Exception as e:
        logger.error(f"Error fetching map for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving city map")


@lru_cache(maxsize=64)
def _serialized_city_comparison_map(city_id: str) -> str:
    """Return only the geometry required by the scenario comparison.

    The full atlas contract includes thermal rasters, provenance collections,
    advanced layers, and raw GeoJSON. Sending that 10+ MB contract to a view
    that uses only priority polygons caused large-city switches to monopolize
    both the API event loop and browser main thread.
    """
    payload = city_map_payload(city_id)
    boundary = payload.get("boundary", [])
    boundary_stride = max(1, math.ceil(len(boundary) / 1800)) if isinstance(boundary, list) else 1
    sampled_boundary = (
        [point for index, point in enumerate(boundary) if index % boundary_stride == 0 or index == len(boundary) - 1]
        if isinstance(boundary, list)
        else []
    )
    compact = {
        "cityId": payload.get("cityId"),
        "cityName": payload.get("cityName"),
        "boundary": sampled_boundary,
        "heatZones": payload.get("heatZones", []),
        # Cooling-access geometry is a separate optional atlas layer. Keeping
        # it out of this bounded comparison contract avoids mixing the scales
        # and prevents thousands of unused polygons from crossing the wire.
        "accessZones": [],
        "fullHeatZoneCount": payload.get("fullHeatZoneCount", len(payload.get("heatZones", []))),
        "fullAccessZoneCount": payload.get("fullAccessZoneCount", len(payload.get("accessZones", []))),
        "displayFeatureLimit": payload.get("displayFeatureLimit"),
        "bounds": payload.get("bounds"),
    }
    return json.dumps(compact, separators=(",", ":"), ensure_ascii=False)


@app.get("/api/v1/cities/{city_id}/map/comparison", response_model=None)
async def city_comparison_map(city_id: str):
    try:
        normalized = normalize_city_key(city_id)
        content = await run_in_threadpool(_serialized_city_comparison_map, normalized)
        return Response(
            content=content,
            media_type="application/json",
            headers={"Cache-Control": "public, max-age=300, stale-while-revalidate=3600"},
        )
    except Exception as exc:
        logger.error("Error fetching comparison map for city %s: %s", city_id, exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving city comparison map")


@app.get("/city-data/{city_id}/{asset_path:path}")
async def city_data_asset(city_id: str, asset_path: str):
    """Serve only city-scoped manifest assets used by lazy-loaded map layers."""
    city_key = normalize_city_key(city_id)
    city_root = (_repo_root() / "data" / "cities" / city_key).resolve()
    requested = (city_root / asset_path).resolve()
    if not asset_path or city_root not in requested.parents or not requested.is_file():
        raise HTTPException(status_code=404, detail="City artifact not found")
    return FileResponse(requested, headers={"Cache-Control": "public, max-age=300, stale-while-revalidate=3600"})


@app.get("/api/v1/cities/{city_id}/live-thermal", response_model=CityLiveThermalAdapterResponse)
async def city_live_thermal(city_id: str):
    try:
        payload = city_map_payload(city_id)
        merged = _merge_live_thermal_sources(payload, city_id)
        live_thermal = merged.get("liveThermalAdapter")
        if not isinstance(live_thermal, dict):
            raise ValueError("Missing or invalid liveThermalAdapter in payload")
        return CityLiveThermalAdapterResponse.model_validate(live_thermal)
    except Exception as e:
        logger.error(f"Error fetching live-thermal for city {city_id}: {str(e)}", exc_info=True)
        # Return degraded response instead of 500
        return CityLiveThermalAdapterResponse.model_validate({
            "status": "unavailable",
            "headline": "Live thermal data temporarily unavailable",
            "detail": "Service is recovering. Please try again shortly.",
            "providerTargets": [],
            "activeSourceCount": 0,
            "autoRefreshEnabled": False,
            "autoRefreshAvailable": False,
            "usingBackupData": False,
            "backupAvailable": False,
        })


@app.post("/api/v1/cities/{city_id}/live-thermal/enable", response_model=CityLiveThermalAdapterResponse)
async def enable_city_live_thermal(city_id: str, request: Request):
    _ACCESS_CONTROL.ensure_access(
        request,
        minimum_role="editor",
        workspace_id=_workspace_id_from_request(request),
    )
    state = _live_thermal_state(city_id)
    config = _city_live_thermal_config(city_id)
    if not config:
        state["status"] = "unavailable"
        state["headline"] = "No live-source thermal adapter is configured for this city yet."
        state["detail"] = "Create data/live_thermal_sources.json entries before enabling auto-refresh."
        state["autoRefreshAvailable"] = False
        state["autoRefreshEnabled"] = False
        _persist_live_thermal_runtime_state()
        return CityLiveThermalAdapterResponse.model_validate(state)
    state["autoRefreshAvailable"] = True
    state["autoRefreshEnabled"] = True
    state["refreshIntervalSec"] = int(config.get("refreshIntervalSec", 900))
    state["providerTargets"] = [str(item) for item in config.get("providerTargets", []) if isinstance(item, str)]
    state["backupAvailable"] = any(
        isinstance(adapter, dict) and isinstance(adapter.get("backupLocation"), str) and bool(str(adapter.get("backupLocation")).strip())
        for adapter in config.get("adapters", [])
    )
    if state.get("status") == "unavailable":
        state["status"] = "planned"
        state["headline"] = "Live thermal adapters are configured and ready."
        state["detail"] = "Auto-refresh can be enabled to keep city thermal layers updated from the configured live feeds."
    _persist_live_thermal_runtime_state()
    _start_live_thermal_worker(city_id)
    _refresh_live_thermal_once(city_id)
    return CityLiveThermalAdapterResponse.model_validate(_live_thermal_state(city_id))


@app.post("/api/v1/cities/{city_id}/live-thermal/disable", response_model=CityLiveThermalAdapterResponse)
async def disable_city_live_thermal(city_id: str, request: Request):
    _ACCESS_CONTROL.ensure_access(
        request,
        minimum_role="editor",
        workspace_id=_workspace_id_from_request(request),
    )
    _stop_live_thermal_worker(city_id)
    state = _live_thermal_state(city_id)
    state["autoRefreshEnabled"] = False
    if state.get("autoRefreshAvailable"):
        state["status"] = "configured" if state.get("lastUpdated") else "planned"
        state["headline"] = "Live thermal auto-refresh is paused."
        state["detail"] = "The latest fetched live thermal payload remains available until a new refresh is requested."
    _persist_live_thermal_runtime_state()
    return CityLiveThermalAdapterResponse.model_validate(state)


@app.post("/api/v1/cities/{city_id}/live-thermal/refresh", response_model=CityLiveThermalAdapterResponse)
async def refresh_city_live_thermal(city_id: str, request: Request):
    try:
        _ACCESS_CONTROL.ensure_access(
            request,
            minimum_role="editor",
            workspace_id=_workspace_id_from_request(request),
        )
        state = _refresh_live_thermal_once(city_id)
        return CityLiveThermalAdapterResponse.model_validate(state)
    except Exception as e:
        logger.error(f"Error refreshing live thermal for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error refreshing live thermal data")


@app.get("/api/v1/cities/{city_id}/spectral", response_model=CitySpectralResponse)
async def city_spectral(city_id: str):
    try:
        normalized = normalize_city_key(city_id)
        experience = resolve_city_experience(normalized)
        spectral_bundle = experience.spectral_bundle
        if spectral_bundle is None:
            # Review-only cities may have source-backed candidate overlays
            # without a promoted spectral bundle. Reuse the canonical map
            # contract so the summary describes the evidence that exists
            # instead of incorrectly reporting an empty city.
            candidate_map = city_map_payload(normalized)
            candidate_heat = candidate_map.get("heatGeojson") or {}
            candidate_access = candidate_map.get("accessGeojson") or {}
            candidate_heat_features = candidate_heat.get("features", []) if isinstance(candidate_heat, dict) else []
            candidate_access_features = candidate_access.get("features", []) if isinstance(candidate_access, dict) else []
            if candidate_heat_features or candidate_access_features:
                profile = get_city_profile(normalized)
                return CitySpectralResponse(
                    cityId=profile.key,
                    summary=(
                        f"{profile.name} has {len(candidate_heat_features)} bottleneck candidate cells and "
                        f"{len(candidate_access_features)} cooling-access candidate cells for scoped review. "
                        "These outputs are not promoted citywide spectral conclusions."
                    ),
                    cheegerFeatureCount=len(candidate_heat_features),
                    coolingZoneCount=len(candidate_access_features),
                    cheegerHighlights=[],
                    coolingHighlights=[],
                    artifactPaths=[path for path in (candidate_map.get("artifactPaths") or []) if isinstance(path, str)],
                )
            return CitySpectralResponse(
                cityId=city_id,
                summary="No local spectral export is present for this city in the repository.",
                cheegerFeatureCount=0,
                coolingZoneCount=0,
                cheegerHighlights=[],
                coolingHighlights=[],
                artifactPaths=[],
            )

        repo_root = _repo_root()
        boundary_path = artifact_path(repo_root, spectral_bundle.boundary_artifact_id)
        cheeger_path = artifact_path(repo_root, spectral_bundle.bottleneck_artifact_id)
        access_path = artifact_path(repo_root, spectral_bundle.cooling_artifact_id)
        if boundary_path is None or cheeger_path is None or access_path is None:
            return CitySpectralResponse(
                cityId=city_id,
                summary="The city is configured for bundled spectral analysis, but the local artifact files are not available.",
                cheegerFeatureCount=0,
                coolingZoneCount=0,
                cheegerHighlights=[],
                coolingHighlights=[],
                artifactPaths=[],
            )
        cheeger_features = _load_geojson_features(cheeger_path)
        access_features = _load_geojson_features(access_path)
        profile = get_city_profile(normalized)
        cheeger_highlights = _spectral_highlights(
            cheeger_features,
            spectral_bundle.bottleneck_score_key,
            spectral_bundle.bottleneck_label,
            "Actual high-priority bottleneck polygon",
        )
        access_highlights = _spectral_highlights(
            access_features,
            spectral_bundle.cooling_score_key,
            spectral_bundle.cooling_label,
            "Actual low-access polygon",
        )
        summary = (
            f"{profile.name} has {len(cheeger_features)} {spectral_bundle.bottleneck_label.lower()} polygons and "
            f"{len(access_features)} low cooling access polygons exported by the pipeline."
        )
        return CitySpectralResponse(
            cityId=profile.key,
            summary=summary,
            cheegerFeatureCount=len(cheeger_features),
            coolingZoneCount=len(access_features),
            cheegerHighlights=cheeger_highlights,
            coolingHighlights=access_highlights,
            artifactPaths=[str(cheeger_path), str(access_path), str(boundary_path)],
        )
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error processing spectral data for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving spectral data")


@app.get("/api/v1/cities/{city_id}/readiness", response_model=PlanningReadinessResponse)
async def city_readiness(city_id: str):
    try:
        return PlanningReadinessResponse.model_validate(_planning_readiness(city_id))
    except Exception as e:
        logger.error(f"Error retrieving readiness for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving planning readiness")


@app.get("/api/v1/heat-sink-analysis")
async def heat_sink_analysis(
    city_id: str = Query("custom", alias="cityId"),
    tau: float = Query(1.2, ge=0.2, le=3.0),
    fiedler_weight: float = Query(0.55, ge=0.0, le=1.0, alias="fiedlerWeight"),
    seam_permeability: float = Query(0.65, ge=0.1, le=1.0, alias="seamPermeability"),
):
    """Return city-package-driven spectral heat-sink analysis.

    The endpoint is deliberately available in the deployed Python API as well
    as the local Node server. It resolves the requested city's registered
    spectral bundle; it never assumes Boston-specific artifact paths.
    """
    normalized = normalize_city_key(city_id)
    profile = get_city_profile(normalized)
    try:
        return await run_in_threadpool(
            _heat_sink_analysis_payload,
            normalized,
            tau,
            fiedler_weight,
            seam_permeability,
        )
    except (OSError, ValueError, KeyError, json.JSONDecodeError, ZeroDivisionError) as exc:
        logger.error("Heat-sink analysis failed for city=%s: %s", normalized, exc, exc_info=True)
        return _empty_heat_sink_payload(
            normalized,
            profile.name,
            {"tau": round(tau, 2), "fiedlerWeight": round(fiedler_weight, 2), "seamPermeability": round(seam_permeability, 2)},
            f"The registered spatial artifacts for {profile.name} could not be analyzed safely.",
        )


@app.get("/api/v1/cities/{city_id}/planner-validation", response_model=PlannerValidationResponse)
async def city_planner_validation(city_id: str):
    try:
        return PlannerValidationResponse.model_validate(_planner_validation(city_id))
    except Exception as e:
        logger.error(f"Error retrieving planner validation for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving planner validation")


@app.get("/api/v1/cities/{city_id}/benchmarks", response_model=BenchmarkSuiteResponse)
async def city_benchmark_suite(city_id: str):
    try:
        return BenchmarkSuiteResponse.model_validate(_benchmark_suite(city_id))
    except Exception as e:
        logger.error(f"Error generating benchmark suite for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error generating benchmark suite")


@app.get("/api/v1/cities/{city_id}/trust-audit", response_model=TrustAuditResponse)
async def city_trust_audit(city_id: str):
    try:
        return TrustAuditResponse.model_validate(_trust_audit(city_id))
    except Exception as e:
        logger.error(f"Error generating trust audit for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error generating trust audit")


@app.get("/api/v1/cities/{city_id}/data-registration", response_model=CityDataRegistrationResponse)
async def city_data_registration_detail(city_id: str):
    try:
        return CityDataRegistrationResponse.model_validate(_city_data_registration_payload(city_id))
    except Exception as e:
        logger.error(f"Error retrieving data registration for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving data registration")


@app.post("/api/v1/cities/{city_id}/data-registration", response_model=CityDataRegistrationResponse)
async def city_data_registration(city_id: str, request: CityDataRegistrationRequest, http_request: Request):
    try:
        _ACCESS_CONTROL.ensure_access(
            http_request,
            minimum_role="editor",
            workspace_id=_workspace_id_from_request(http_request),
        )
        with _RUNTIME_STATE_LOCK:
            city = _CITY_STORE.get(city_id)
            if city is None:
                raise HTTPException(status_code=404, detail="City not found")
            city["thermalInputsRegistered"] = bool(request.thermal_inputs_registered) if request.thermal_inputs_registered is not None else bool(city.get("thermalInputsRegistered"))
            city["artifactBundleRegistered"] = bool(request.artifact_bundle_registered) if request.artifact_bundle_registered is not None else bool(city.get("artifactBundleRegistered"))
            city["bottleneckOverlayRegistered"] = bool(request.bottleneck_overlay_registered) if request.bottleneck_overlay_registered is not None else bool(city.get("bottleneckOverlayRegistered"))
            city["coolingOverlayRegistered"] = bool(request.cooling_overlay_registered) if request.cooling_overlay_registered is not None else bool(city.get("coolingOverlayRegistered"))
            if request.thermal_inputs_path is not None:
                verified_path, _ = _verify_city_path(request.thermal_inputs_path)
                city["thermalInputsPath"] = verified_path
            if request.artifact_bundle_path is not None:
                verified_path, _ = _verify_city_path(request.artifact_bundle_path)
                city["artifactBundlePath"] = verified_path
            if request.bottleneck_overlay_path is not None:
                verified_path, _ = _verify_city_path(request.bottleneck_overlay_path)
                city["bottleneckOverlayPath"] = verified_path
            if request.cooling_overlay_path is not None:
                verified_path, _ = _verify_city_path(request.cooling_overlay_path)
                city["coolingOverlayPath"] = verified_path
            _CITY_STORE[city_id] = city
            _persist_runtime_cities()
        return CityDataRegistrationResponse.model_validate(_city_data_registration_payload(city_id))
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error updating data registration for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error updating data registration")


@app.post("/api/v1/cities/onboard", response_model=CityOnboardingResponse)
async def onboard_city(request: CityOnboardingRequest, http_request: Request):
    _ACCESS_CONTROL.ensure_access(
        http_request,
        minimum_role="editor",
        workspace_id=_workspace_id_from_request(http_request),
    )
    city_key = normalize_city_key(request.city_id or request.name)
    profile = get_city_profile(city_key)
    if request.boundary_source not in {"upload", "catalog"}:
        raise HTTPException(status_code=400, detail="Boundary source must be an uploaded GeoJSON or a registered catalog boundary.")
    if request.boundary_source == "catalog" and not profile.boundary_candidates:
        raise HTTPException(status_code=400, detail="This city has no registered catalog boundary; upload a validated GeoJSON boundary instead.")
    onboarding = profile.onboarding or {}
    options = onboarding.get("jurisdictionOptions", []) if isinstance(onboarding.get("jurisdictionOptions"), list) else []
    option = next((item for item in options if isinstance(item, dict) and item.get("id") == request.jurisdiction_id), None)
    if onboarding.get("jurisdictionRequired") is True:
        if option is None or option.get("type") != request.jurisdiction_type:
            raise HTTPException(status_code=400, detail="Choose a valid legal study jurisdiction before uploading its boundary.")

    boundary_path = request.boundary_path
    if request.boundary_source == "upload":
        upload_path = _persist_uploaded_boundary(city_key, request.boundary_file_name, request.boundary_geojson_text)
        boundary_path = str(upload_path)
    elif boundary_path is not None:
        boundary_path, _ = _verify_city_path(boundary_path)
    summary = city_onboarding_summary(city_key, boundary_path, repo_root=_repo_root())
    city = summary["city"]
    if isinstance(city, dict):
        if not summary["boundary_available"]:
            raise HTTPException(
                status_code=400,
                detail="Boundary source requires a valid boundary file, but no resolvable GeoJSON was found.",
            )
        city_profile = {
            "id": city_key,
            "name": request.name.strip() or city.get("name", "Custom City"),
            "region": request.region.strip() or "Custom",
            "population": request.population.strip() or "Unknown",
            "status": "Ready" if is_bundled_city(city_key) else "Research" if summary["boundary_available"] else "Needs boundary",
            "bundled": is_bundled_city(city_key),
            "releaseStage": city_release_stage(city_key),
            "baselineTempC": city.get("baseline_temp_c"),
            "canopyCoverage": "Unknown",
            "planningCostMultiplier": float(city.get("planning_cost_multiplier", 1.0) or 1.0),
            "description": request.notes.strip() or city.get("demo_notes", "Onboarded through the TanStack city wizard."),
            "boundaryPath": summary.get("boundary_path"),
            "boundaryAvailable": bool(summary.get("boundary_available")),
            "boundarySource": request.boundary_source,
            "thermalInputsRegistered": False,
            "artifactBundleRegistered": False,
            "bottleneckOverlayRegistered": False,
            "coolingOverlayRegistered": False,
            "thermalInputsPath": None,
            "artifactBundlePath": None,
            "bottleneckOverlayPath": None,
            "coolingOverlayPath": None,
            "jurisdictionId": request.jurisdiction_id,
            "jurisdictionType": request.jurisdiction_type,
            "onboarding": onboarding or None,
        }
        with _RUNTIME_STATE_LOCK:
            _CITY_STORE[str(city_profile["id"])] = city_profile
            _persist_runtime_cities()
        summary["city"] = CityProfileResponse.model_validate(city_profile)
    return summary


@app.get("/api/v1/scenarios", response_model=list[ScenarioRecordResponse])
async def scenarios(city_id: str | None = None):
    try:
        records = _SCENARIO_STORE if city_id is None else [item for item in _SCENARIO_STORE if item.get("cityId") == city_id]
        benchmark_cost = None
        benchmark = _cost_source_by_id("la-cool-communities-1997")
        if isinstance(benchmark, dict) and benchmark.get("estimatedCostUsd"):
            benchmark_cost = int(benchmark.get("estimatedCostUsd", 0))
        result = []
        for record in records:
            if not isinstance(record, dict):
                logger.warning(f"Skipping invalid scenario record: {record}")
                continue
            try:
                stored_evidence = record.get("evidenceSummary")
                evidence = dict(stored_evidence) if isinstance(stored_evidence, dict) else _evidence_summary(record.get("recommendedActions", []))
                result.append(
                    ScenarioRecordResponse.model_validate(
                        {
                            **record,
                            "recommendedActions": record.get("recommendedActions", []),
                            "allocationSummary": record.get(
                                "allocationSummary",
                                _allocation_summary(int(record.get("budgetUsd", 0) or 0), record.get("recommendedActions", [])),
                            ),
                            # Saved scenarios are historical snapshots. Reusing
                            # their recorded evidence summary is both faster and
                            # more truthful than silently reinterpreting them on
                            # every GET request using today's city artifacts.
                            "evidenceSummary": evidence,
                            "benchmarkSummary": record.get(
                                "benchmarkSummary",
                                _benchmark_summary(int(record.get("budgetUsd", 0) or 0), benchmark_cost),
                            ),
                        }
                    )
                )
            except Exception as e:
                logger.warning(f"Error validating scenario record {record.get('id')}: {str(e)}")
                continue
        return result
    except Exception as e:
        logger.error(f"Error retrieving scenarios for city {city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error retrieving scenarios")


@app.get("/api/v1/scenarios/preview", response_model=ScenarioRecordResponse)
async def preview_scenario(
    city_id: str,
    budget_usd: int = Query(ge=1),
    planning_mode: str = "best_under_budget",
    label: Annotated[str | None, Query(max_length=160)] = None,
    preset_key: Annotated[str | None, Query(max_length=80)] = None,
):
    """Compute a read-only what-if without relying on serverless storage."""
    if city_id not in _CITY_STORE:
        raise HTTPException(status_code=404, detail="City not found")
    normalized_mode = normalize_planning_mode(planning_mode)
    normalized_label = label.strip() if label and label.strip() else None
    normalized_preset = preset_key.strip() if preset_key and preset_key.strip() else None
    record = _benchmark_scenario(
        city_id,
        budget_usd,
        label=normalized_label,
        preset_key=normalized_preset,
        planning_mode=normalized_mode,
    )
    fingerprint = hashlib.sha256(
        f"{city_id}|{budget_usd}|{normalized_mode}|{normalized_label or ''}|{normalized_preset or ''}".encode()
    ).hexdigest()[:12]
    record["id"] = f"preview-{fingerprint}"
    return ScenarioRecordResponse.model_validate(record)


@app.get("/api/v1/cost-sources", response_model=list[CostSourceResponse])
async def cost_sources():
    return [CostSourceResponse.model_validate(source) for source in _COST_SOURCES]


@app.get("/api/v1/interventions", response_model=list[InterventionRecordResponse])
async def interventions():
    return [InterventionRecordResponse.model_validate(item) for item in _INTERVENTIONS]


@app.post("/api/v1/scenarios/what-if", response_model=ScenarioRecordResponse)
async def create_what_if(request: ScenarioCreateRequest, http_request: Request):
    try:
        _ACCESS_CONTROL.ensure_access(
            http_request,
            minimum_role="editor",
            workspace_id=_workspace_id_from_request(http_request),
        )
        record = _benchmark_scenario(
            request.city_id,
            request.budget_usd,
            label=request.label,
            preset_key=request.preset_key,
            planning_mode=request.planning_mode,
        )
        with _RUNTIME_STATE_LOCK:
            _SCENARIO_STORE.insert(0, record)
            _persist_runtime_scenarios()
        return ScenarioRecordResponse.model_validate(record)
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error creating what-if scenario for {request.city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error creating scenario")


@app.post("/api/v1/scenarios/reset", response_model=ScenarioResetResponse)
async def reset_scenarios(request: ScenarioResetRequest, http_request: Request):
    try:
        _ACCESS_CONTROL.ensure_access(
            http_request,
            minimum_role="editor",
            workspace_id=_workspace_id_from_request(http_request),
        )
        city_key = normalize_city_key(request.city_id)
        with _RUNTIME_STATE_LOCK:
            cleared_count = len([item for item in _SCENARIO_STORE if item.get("cityId") == city_key])
            if cleared_count > 0:
                _SCENARIO_STORE[:] = [item for item in _SCENARIO_STORE if item.get("cityId") != city_key]
                _persist_runtime_scenarios()
        record = _benchmark_scenario(
            request.city_id,
            request.budget_usd,
            label=request.label,
            preset_key=request.preset_key,
            planning_mode=request.planning_mode,
        )
        with _RUNTIME_STATE_LOCK:
            _SCENARIO_STORE.insert(0, record)
            _persist_runtime_scenarios()
        return ScenarioResetResponse.model_validate({
            "clearedCount": cleared_count,
            "scenario": record,
        })
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error resetting scenarios for {request.city_id}: {str(e)}", exc_info=True)
        raise HTTPException(status_code=500, detail="Error resetting scenarios")


app.include_router(
    create_runs_router(
        run_store=_RUN_STORE,
        city_store=_CITY_STORE,
        runtime_state_lock=_RUNTIME_STATE_LOCK,
        persist_runtime_runs=_persist_runtime_runs,
        resolve_city_experience=resolve_city_experience,
        utc_now=utc_now,
        access_control=_ACCESS_CONTROL,
        workspace_id_from_request=_workspace_id_from_request,
        enqueue_run_execution=_enqueue_run_execution_job,
        serverless_runtime=is_serverless_runtime,
    )
)
app.include_router(
    create_artifacts_router(
        artifact_catalog=_artifact_catalog,
        artifact_path_by_id=_artifact_path_by_id,
    )
)


@app.get("/api/v1/robustness/lab", response_model=RobustnessLabResponse)
async def robustness_lab():
    return RobustnessLabResponse.model_validate(_toy_robustness_payload())


@app.get("/api/v1/robustness/lab/preview", response_model=RobustnessLabResponse)
async def preview_robustness_experiment(
    edge_retention: Annotated[float, Query(alias="edgeRetention", ge=0.1, le=1.0)] = 0.7,
    trials: Annotated[int, Query(ge=32, le=2048)] = 256,
    redundant_links: Annotated[int, Query(alias="redundantLinks", ge=0, le=3)] = 1,
):
    """Run the repeatable public experiment without creating server state."""
    return RobustnessLabResponse.model_validate(
        _toy_robustness_payload(
            edge_retention=edge_retention,
            trials=trials,
            redundant_links=redundant_links,
        )
    )


@app.post("/api/v1/robustness/lab/experiment", response_model=RobustnessLabResponse)
async def run_robustness_experiment(request: RobustnessLabExperimentRequest):
    return RobustnessLabResponse.model_validate(
        _toy_robustness_payload(
            edge_retention=request.edge_retention,
            trials=request.trials,
            redundant_links=request.redundant_links,
        )
    )
