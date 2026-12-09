import { normalizeCityKey } from "./study-city";
import { CITY_CATALOG } from "./city-catalog";
import type { AddressAdviceContext, ArtifactRecord, AuthSession, BenchmarkSuite, BundledPackage, CityComparisonMapData, CityDataRegistration, CityDataUploadResult, CityDataUploadRole, CityExperience, CityLiveThermalAdapter, CityMapData, CityOnboardingContract, CityOnboardingInput, CityOnboardingResult, CityProfile, CitySpectral, CostSource, HeatSinkAnalysisPayload, InterventionRecord, MitigationLabBaseline, MitigationLabGraphBaseline, MitigationLabGraphDelta, PackageValidation, PlannerValidation, PlanningMode, PlanningReadiness, RobustnessLab, RobustnessLabExperiment, RunDetail, RunRecord, ScenarioRecord, TrustAudit, WorkspaceMembership } from "./types";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "/api";
// Keep the app responsive when a local or remote service is unavailable.
// A single, brief retry catches transient failures without trapping people on a spinner.
export const API_TIMEOUT_MS = 8000;
export const PUBLIC_COMPUTATION_TIMEOUT_MS = 45_000;
// Scenario previews perform a bounded allocation calculation and can be
// slower on a serverless cold start than ordinary metadata requests. Keep a
// finite limit, but do not classify a valid slow preview as a connection error.
export const SCENARIO_PREVIEW_TIMEOUT_MS = PUBLIC_COMPUTATION_TIMEOUT_MS;
// Map payloads contain GeoJSON and thermal surfaces and can legitimately take
// longer than small metadata requests. Keep a finite upper bound, but do not
// abort a valid city atlas using the general-purpose API timeout.
export const CITY_MAP_TIMEOUT_MS = 45_000;
// Spectral graph analysis is CPU-bound on a cold artifact version. It is
// cached server-side, but the first valid calculation must not inherit the
// short metadata deadline.
export const HEAT_SINK_TIMEOUT_MS = 45_000;
export const DEFAULT_HEAT_SINK_PARAMETERS = Object.freeze({
  tau: 1.2,
  fiedlerWeight: 0.55,
  seamPermeability: 0.65,
});
const MAX_RETRIES = 1;
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const API_KEY_STORAGE_KEY = "uhd.api-key";
const WORKSPACE_STORAGE_KEY = "uhd.workspace-id";

const runtimeGlobal = globalThis as typeof globalThis & {
  localStorage?: Storage;
  crypto?: Crypto;
  setTimeout: typeof setTimeout;
  clearTimeout: typeof clearTimeout;
};

export class ApiError extends Error {
  status: number;
  requestId: string | null;
  body: unknown;

  constructor(message: string, status: number, requestId: string | null, body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.requestId = requestId;
    this.body = body;
  }
}

function arrayValue<T>(value: unknown): T[] {
  return Array.isArray(value) ? value as T[] : [];
}

function normalizeCityExperience(payload: CityExperience): CityExperience {
  return {
    ...payload,
    exportArtifactIds: arrayValue(payload.exportArtifactIds),
    runSeedArtifactIds: arrayValue(payload.runSeedArtifactIds),
    starterScenarios: arrayValue(payload.starterScenarios),
    studyCards: arrayValue(payload.studyCards),
    availablePackageIds: arrayValue(payload.availablePackageIds),
  };
}

function normalizeCityMap(payload: CityMapData): CityMapData {
  return {
    ...payload,
    boundary: arrayValue(payload.boundary),
    heatZones: arrayValue(payload.heatZones),
    accessZones: arrayValue(payload.accessZones),
    legend: arrayValue(payload.legend),
    highlights: arrayValue(payload.highlights),
    artifactPaths: arrayValue(payload.artifactPaths),
    thermalSources: arrayValue(payload.thermalSources),
    advancedLayers: arrayValue(payload.advancedLayers),
    layerProvenance: arrayValue(payload.layerProvenance),
    truthMode: payload.truthMode ? {
      ...payload.truthMode,
      notes: arrayValue(payload.truthMode.notes),
    } : payload.truthMode,
  };
}

function normalizePlanningReadiness(payload: PlanningReadiness): PlanningReadiness {
  return { ...payload, checks: arrayValue(payload.checks) };
}

function normalizeTrustAudit(payload: TrustAudit): TrustAudit {
  return {
    ...payload,
    benchmarkProtocol: arrayValue(payload.benchmarkProtocol),
    reproducibilityManifest: arrayValue(payload.reproducibilityManifest),
    provenanceAudit: arrayValue(payload.provenanceAudit),
    notes: arrayValue(payload.notes),
  };
}

function sleep(ms: number) {
  return new Promise((resolve) => runtimeGlobal.setTimeout(resolve, ms));
}

function readStoredValue(key: string): string | null {
  try {
    return runtimeGlobal.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function writeStoredValue(key: string, value: string | null): void {
  try {
    if (value === null || value.trim() === "") {
      runtimeGlobal.localStorage?.removeItem(key);
      return;
    }
    runtimeGlobal.localStorage?.setItem(key, value);
  } catch {
    // Ignore storage failures to keep API requests functional in privacy-restricted contexts.
  }
}

function makeRequestId() {
  if (runtimeGlobal.crypto?.randomUUID) {
    return runtimeGlobal.crypto.randomUUID();
  }
  return `uhd-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function mergeHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers ?? {});
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const apiKey = readStoredValue(API_KEY_STORAGE_KEY);
  const workspaceId = readStoredValue(WORKSPACE_STORAGE_KEY);
  if (apiKey && !headers.has("x-api-key")) {
    headers.set("x-api-key", apiKey);
  }
  if (workspaceId && !headers.has("x-workspace-id")) {
    headers.set("x-workspace-id", workspaceId);
  }
  if (!headers.has("x-request-id")) {
    headers.set("x-request-id", makeRequestId());
  }
  return headers;
}

function shouldRetry(method: string, errorOrStatus: Error | number, attempt: number): boolean {
  if (attempt >= MAX_RETRIES) {
    return false;
  }
  const isSafe = method === "GET" || method === "HEAD";
  if (!isSafe) {
    return false;
  }
  if (typeof errorOrStatus === "number") {
    return RETRYABLE_STATUS.has(errorOrStatus);
  }
  return errorOrStatus.name === "AbortError" || errorOrStatus instanceof TypeError;
}

async function fetchJson<T>(path: string, init?: RequestInit, timeoutMs = API_TIMEOUT_MS): Promise<T> {
  const method = (init?.method ?? "GET").toUpperCase();
  const headers = mergeHeaders(init);
  const requestInit = { ...init, method, headers };
  const externalSignal = init?.signal;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    if (externalSignal?.aborted) {
      throw new DOMException("Request cancelled", "AbortError");
    }
    const controller = new AbortController();
    let timedOut = false;
    const cancelFromCaller = () => controller.abort();
    externalSignal?.addEventListener("abort", cancelFromCaller, { once: true });
    const timeout = runtimeGlobal.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
    try {
      const response = await fetch(`${API_BASE_URL}${path}`, {
        ...requestInit,
        signal: controller.signal,
      });
      runtimeGlobal.clearTimeout(timeout);

      if (!response.ok) {
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          body = null;
        }
        if (shouldRetry(method, response.status, attempt)) {
          await sleep(120 * (attempt + 1));
          continue;
        }
        throw new ApiError(
          `Request failed with status ${response.status}`,
          response.status,
          response.headers.get("x-request-id"),
          body,
        );
      }

      return response.json() as Promise<T>;
    } catch (error) {
      runtimeGlobal.clearTimeout(timeout);
      const cancelledByCaller = Boolean(externalSignal?.aborted && !timedOut);
      const normalized = timedOut
        ? new Error(`Request timed out after ${Math.round(timeoutMs / 1000)} seconds: ${path}`)
        : error instanceof Error
          ? error
          : new Error("Unknown fetch error");
      if (cancelledByCaller) {
        throw normalized;
      }
      if (shouldRetry(method, normalized, attempt)) {
        lastError = normalized;
        await sleep(120 * (attempt + 1));
        continue;
      }
      throw normalized;
    } finally {
      externalSignal?.removeEventListener("abort", cancelFromCaller);
    }
  }

  throw lastError ?? new Error("Request failed after retries");
}

type PublicComputationValue = string | number | boolean | null | undefined;

/**
 * Execute a deterministic, non-persistent calculation through an idempotent
 * GET contract. This keeps public tools compatible with default-deny mutation
 * auth, serverless cold starts, retries, and horizontally scaled runtimes.
 */
function fetchPublicComputation<T>(
  path: string,
  parameters: Record<string, PublicComputationValue>,
  timeoutMs = PUBLIC_COMPUTATION_TIMEOUT_MS,
  signal?: AbortSignal,
): Promise<T> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(parameters)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      query.set(key, String(value));
    }
  }
  const serialized = query.toString();
  const suffix = serialized ? `?${serialized}` : "";
  return fetchJson<T>(`${path}${suffix}`, { method: "GET", signal }, timeoutMs);
}

export function configureApiAccess(input: { apiKey?: string | null; workspaceId?: string | null }) {
  if (input.apiKey !== undefined) {
    writeStoredValue(API_KEY_STORAGE_KEY, input.apiKey ?? null);
  }
  if (input.workspaceId !== undefined) {
    writeStoredValue(WORKSPACE_STORAGE_KEY, input.workspaceId ?? null);
  }
}

export function clearApiAccess() {
  writeStoredValue(API_KEY_STORAGE_KEY, null);
  writeStoredValue(WORKSPACE_STORAGE_KEY, null);
}

export function getApiAccessSnapshot(): { apiKey: string; workspaceId: string } {
  return {
    apiKey: readStoredValue(API_KEY_STORAGE_KEY) ?? "",
    workspaceId: readStoredValue(WORKSPACE_STORAGE_KEY) ?? "default",
  };
}

export async function getAuthSession(): Promise<AuthSession> {
  return fetchJson<AuthSession>("/v1/auth/session");
}

export async function listWorkspaces(): Promise<WorkspaceMembership[]> {
  return fetchJson<WorkspaceMembership[]>("/v1/workspaces");
}

export async function listCities(): Promise<CityProfile[]> {
  try {
    const payload = await fetchJson<{ cities: CityProfile[] }>("/v1/cities");
    if (!Array.isArray(payload.cities) || payload.cities.length === 0) {
      throw new Error("The city API returned an empty catalog");
    }
    return payload.cities;
  } catch (apiError) {
    // The catalog is generated from data/city_catalog.json during every build.
    // It keeps the directory usable during a transient/API deployment failure
    // without inventing or duplicating city metadata. Detail routes still
    // surface their own API errors if the backend remains unavailable.
    try {
      // This fallback is part of the loading path, so it must have the same
      // bounded behavior as API requests. A stalled static asset request used
      // to leave the city directory in a perpetual loading state.
      const controller = new AbortController();
      const timeout = runtimeGlobal.setTimeout(() => controller.abort(), API_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch("/city-catalog.json", { cache: "no-store", signal: controller.signal });
      } finally {
        runtimeGlobal.clearTimeout(timeout);
      }
      if (!response.ok) throw new Error(`Static city catalog request failed with status ${response.status}`);
      const payload = await response.json() as { cities?: CityProfile[] };
      if (!Array.isArray(payload.cities) || payload.cities.length === 0) throw new Error("Static city catalog was empty");
      return payload.cities.map((city) => ({
        ...city,
        status: city.bundled ? "Ready" : city.releaseStage === "validated_review" || city.reviewCandidateAvailable ? "Validated review" : "Research",
        description: city.description ?? "",
      }));
    } catch {
      // The catalog is also bundled into the application module. This final
      // synchronous fallback keeps the directory usable when both the API and
      // the separately staged static asset are temporarily unavailable.
      return CITY_CATALOG.map((city) => ({
        ...city,
        releaseStage: city.bundled ? "bundled" : "upload_first",
        reviewCandidateAvailable: false,
      }));
    }
  }
}

export async function getCity(cityId: string, signal?: AbortSignal): Promise<CityProfile> {
  return fetchJson<CityProfile>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}`, { signal });
}

export async function getCityOnboardingContract(cityId: string, signal?: AbortSignal): Promise<CityOnboardingContract> {
  return fetchJson<CityOnboardingContract>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/onboarding-contract`, { signal });
}

export async function getAddressAdviceContext(cityId: string): Promise<AddressAdviceContext> {
  return fetchJson<AddressAdviceContext>(`/v1/address-advice/cities/${encodeURIComponent(normalizeCityKey(cityId))}`);
}

export async function listCityExperiences(): Promise<CityExperience[]> {
  const payload = await fetchJson<CityExperience[]>("/v1/city-experiences");
  return arrayValue<CityExperience>(payload).map(normalizeCityExperience);
}

export async function listBundledPackages(): Promise<BundledPackage[]> {
  return fetchJson<BundledPackage[]>("/v1/bundled-packages");
}

export async function getBundledPackage(packageId: string): Promise<BundledPackage> {
  return fetchJson<BundledPackage>(`/v1/bundled-packages/${encodeURIComponent(packageId)}`);
}

export async function validateBundledPackage(packageId: string): Promise<PackageValidation> {
  return fetchJson<PackageValidation>(`/v1/bundled-packages/${encodeURIComponent(packageId)}/validate`);
}

export async function getCityExperience(cityId: string, signal?: AbortSignal): Promise<CityExperience> {
  return normalizeCityExperience(await fetchJson<CityExperience>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/experience`, { signal }));
}

export async function getCityMap(cityId: string, signal?: AbortSignal): Promise<CityMapData> {
  return normalizeCityMap(await fetchJson<CityMapData>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/map`, { signal }, CITY_MAP_TIMEOUT_MS));
}

export async function getCityComparisonMap(cityId: string, signal?: AbortSignal): Promise<CityComparisonMapData> {
  const payload = await fetchJson<CityComparisonMapData>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/map/comparison`, { signal }, CITY_MAP_TIMEOUT_MS);
  return {
    ...payload,
    boundary: arrayValue(payload.boundary),
    heatZones: arrayValue(payload.heatZones),
    accessZones: arrayValue(payload.accessZones),
  };
}

export async function getMitigationLabBaseline(cityId = "custom"): Promise<MitigationLabBaseline> {
  return fetchJson<MitigationLabBaseline>(`/v1/mitigation-lab/baselines/${encodeURIComponent(normalizeCityKey(cityId))}`);
}

export async function getMitigationLabGraphBaseline(): Promise<MitigationLabGraphBaseline> {
  return fetchJson<MitigationLabGraphBaseline>("/v1/mitigation-lab/graph-baseline");
}

export async function getMitigationLabGraphDelta(redundantLinks: number): Promise<MitigationLabGraphDelta> {
  return fetchPublicComputation<MitigationLabGraphDelta>(
    "/v1/mitigation-lab/graph-delta/preview",
    { redundantLinks },
  );
}

export type HeatSinkAnalysisParameters = {
  cityId?: string;
  tau?: number;
  fiedlerWeight?: number;
  seamPermeability?: number;
};

function normalizedHeatSinkParameters(params?: HeatSinkAnalysisParameters) {
  return {
    cityId: normalizeCityKey(params?.cityId ?? "boston"),
    tau: params?.tau ?? DEFAULT_HEAT_SINK_PARAMETERS.tau,
    fiedlerWeight: params?.fiedlerWeight ?? DEFAULT_HEAT_SINK_PARAMETERS.fiedlerWeight,
    seamPermeability: params?.seamPermeability ?? DEFAULT_HEAT_SINK_PARAMETERS.seamPermeability,
  };
}

export function heatSinkAnalysisQueryKey(params?: HeatSinkAnalysisParameters) {
  const normalized = normalizedHeatSinkParameters(params);
  return [
    "heat-sink-analysis",
    normalized.cityId,
    normalized.tau,
    normalized.fiedlerWeight,
    normalized.seamPermeability,
  ] as const;
}

export async function getHeatSinkAnalysis(
  params?: HeatSinkAnalysisParameters,
  signal?: AbortSignal,
): Promise<HeatSinkAnalysisPayload> {
  const normalized = normalizedHeatSinkParameters(params);
  const query = new URLSearchParams();
  query.set("cityId", normalized.cityId);
  query.set("tau", String(normalized.tau));
  query.set("fiedlerWeight", String(normalized.fiedlerWeight));
  query.set("seamPermeability", String(normalized.seamPermeability));
  return fetchJson<HeatSinkAnalysisPayload>(
    `/v1/heat-sink-analysis?${query.toString()}`,
    { signal },
    HEAT_SINK_TIMEOUT_MS,
  );
}

export async function getCityLiveThermal(cityId: string, signal?: AbortSignal): Promise<CityLiveThermalAdapter> {
  return fetchJson<CityLiveThermalAdapter>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/live-thermal`, { signal });
}

export async function enableCityLiveThermal(cityId: string) {
  return fetchJson(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/live-thermal/enable`, {
    method: "POST",
  });
}

export async function disableCityLiveThermal(cityId: string) {
  return fetchJson(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/live-thermal/disable`, {
    method: "POST",
  });
}

export async function refreshCityLiveThermal(cityId: string) {
  return fetchJson(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/live-thermal/refresh`, {
    method: "POST",
  });
}

export async function getCityReadiness(cityId: string, signal?: AbortSignal): Promise<PlanningReadiness> {
  return normalizePlanningReadiness(await fetchJson<PlanningReadiness>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/readiness`, { signal }));
}

export async function getCityPlannerValidation(cityId: string, signal?: AbortSignal): Promise<PlannerValidation> {
  return fetchJson<PlannerValidation>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/planner-validation`, { signal });
}

export async function getCityBenchmarkSuite(cityId: string, signal?: AbortSignal): Promise<BenchmarkSuite> {
  return fetchJson<BenchmarkSuite>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/benchmarks`, { signal });
}

export async function getCityTrustAudit(cityId: string, signal?: AbortSignal): Promise<TrustAudit> {
  return normalizeTrustAudit(await fetchJson<TrustAudit>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/trust-audit`, { signal }));
}

export async function registerCityData(
  cityId: string,
  input: {
    thermalInputsRegistered: boolean;
    artifactBundleRegistered: boolean;
    bottleneckOverlayRegistered: boolean;
    coolingOverlayRegistered: boolean;
    thermalInputsPath?: string | null;
    artifactBundlePath?: string | null;
    bottleneckOverlayPath?: string | null;
    coolingOverlayPath?: string | null;
  },
): Promise<CityDataRegistration> {
  return fetchJson<CityDataRegistration>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/data-registration`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getCityDataRegistration(cityId: string, signal?: AbortSignal): Promise<CityDataRegistration> {
  return fetchJson<CityDataRegistration>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/data-registration`, { signal });
}

export async function uploadCityData(cityId: string, role: CityDataUploadRole, fileName: string, content: string): Promise<CityDataUploadResult> {
  return fetchJson<CityDataUploadResult>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/data-registration/upload`, {
    method: "POST",
    body: JSON.stringify({ role, fileName, content }),
  });
}

export async function getCitySpectral(cityId: string, signal?: AbortSignal): Promise<CitySpectral> {
  return fetchJson<CitySpectral>(`/v1/cities/${encodeURIComponent(normalizeCityKey(cityId))}/spectral`, { signal });
}

export async function onboardCity(input: CityOnboardingInput): Promise<CityOnboardingResult> {
  const isUpload = input.boundarySource === "upload";
  const isCatalog = input.boundarySource === "catalog";
  return fetchJson("/v1/cities/onboard", {
    method: "POST",
    body: JSON.stringify({
      cityId: input.cityId,
      name: input.name,
      region: input.region,
      population: input.population,
      boundarySource: input.boundarySource,
      notes: input.notes,
      jurisdictionId: input.jurisdictionId,
      jurisdictionType: input.jurisdictionType,
      boundary_path: isCatalog ? input.boundaryPath || null : null,
      boundary_file_name: isUpload ? input.boundaryFileName : null,
      boundary_geojson_text: isUpload ? input.boundaryGeojsonText : null,
    }),
  });
}

export async function listScenarios(cityId?: string, signal?: AbortSignal): Promise<ScenarioRecord[]> {
  const query = cityId ? `?city_id=${encodeURIComponent(normalizeCityKey(cityId))}` : "";
  return fetchJson<ScenarioRecord[]>(`/v1/scenarios${query}`, { signal });
}

type WhatIfGenerationOptions = { label?: string; presetKey?: string | null; planningMode?: PlanningMode };

/** Stateless comparison source; safe across serverless cold starts and deployments. */
export async function previewWhatIfScenario(
  cityId: string,
  budgetUsd: number,
  planningMode: PlanningMode,
  options?: Pick<WhatIfGenerationOptions, "label" | "presetKey">,
  signal?: AbortSignal,
): Promise<ScenarioRecord> {
  return fetchPublicComputation<ScenarioRecord>(
    "/v1/scenarios/preview",
    {
      city_id: normalizeCityKey(cityId),
      budget_usd: budgetUsd,
      planning_mode: planningMode,
      label: options?.label?.trim(),
      preset_key: options?.presetKey?.trim(),
    },
    SCENARIO_PREVIEW_TIMEOUT_MS,
    signal,
  );
}

export async function listCostSources(): Promise<CostSource[]> {
  return fetchJson<CostSource[]>("/v1/cost-sources");
}

export async function listInterventions(): Promise<InterventionRecord[]> {
  return fetchJson<InterventionRecord[]>("/v1/interventions");
}

export async function createWhatIfScenarios(
  cityId: string,
  budgetUsd: number,
  options?: WhatIfGenerationOptions,
): Promise<ScenarioRecord> {
  // Public what-if generation is deterministic computation, not a durable
  // mutation. Use the read-only contract so it works identically on local,
  // serverless, and horizontally scaled runtimes without auth or scratch DB
  // persistence. Authenticated POST remains available for future durable
  // scenario storage clients.
  return previewWhatIfScenario(
    cityId,
    budgetUsd,
    options?.planningMode ?? "best_under_budget",
    options,
  );
}

export async function resetAndGenerateScenarios(
  cityId: string,
  budgetUsd: number,
  options?: { label?: string; presetKey?: string | null; planningMode?: PlanningMode },
): Promise<{ clearedCount: number; scenario: ScenarioRecord }> {
  return fetchJson<{ clearedCount: number; scenario: ScenarioRecord }>("/v1/scenarios/reset", {
    method: "POST",
    body: JSON.stringify({
      cityId: normalizeCityKey(cityId),
      budgetUsd,
      label: options?.label,
      presetKey: options?.presetKey ?? null,
      planningMode: options?.planningMode ?? "best_under_budget",
    }),
  });
}

export async function listRuns(cityId?: string, signal?: AbortSignal): Promise<RunRecord[]> {
  const query = cityId ? `?city_id=${encodeURIComponent(normalizeCityKey(cityId))}` : "";
  const response = await fetchJson<{ runs: any[] }>(`/v1/runs${query}`, { signal });
  
  // Normalize response to ensure required fields are present and correctly named
  const runs = response.runs ?? [];
  return runs.map(run => ({
    id: run.id ?? "",
    cityId: run.cityId ?? run.city_id ?? "",
    scenario: run.scenario ?? "",
    queueJobId: run.queueJobId ?? run.queue_job_id ?? null,
    status: run.status ?? "queued",
    progress: typeof run.progress === "number" ? run.progress : 0,
    // CRITICAL: Ensure updatedAt is always a string, never undefined
    updatedAt: String(run.updatedAt ?? run.updated_at ?? run.createdAt ?? run.created_at ?? new Date().toISOString()),
    outputs: Array.isArray(run.outputs) ? run.outputs : [],
    summary: run.summary ?? "",
    outputArtifactIds: Array.isArray(run.outputArtifactIds ?? run.output_artifact_ids) ? (run.outputArtifactIds ?? run.output_artifact_ids) : [],
    logs: Array.isArray(run.logs) ? run.logs : [],
  })) as RunRecord[];
}

export async function getRun(runId: string): Promise<RunDetail> {
  return fetchJson<RunDetail>(`/v1/runs/${encodeURIComponent(runId)}`);
}

export async function listArtifacts(): Promise<ArtifactRecord[]> {
  return fetchJson<ArtifactRecord[]>("/v1/artifacts");
}

export async function getRobustnessLab(): Promise<RobustnessLab> {
  return fetchJson<RobustnessLab>("/v1/robustness/lab");
}

export async function runRobustnessExperiment(experiment: RobustnessLabExperiment): Promise<RobustnessLab> {
  return fetchPublicComputation<RobustnessLab>("/v1/robustness/lab/preview", {
    edgeRetention: experiment.edgeRetention,
    trials: experiment.trials,
    redundantLinks: experiment.redundantLinks,
  });
}

export async function queueRun(cityId: string, scenario: string): Promise<RunRecord> {
  return fetchJson<RunRecord>("/v1/runs", {
    method: "POST",
    body: JSON.stringify({ cityId: normalizeCityKey(cityId), scenario }),
  });
}

export function artifactDownloadUrl(artifactId: string): string {
  return `${API_BASE_URL}/v1/artifacts/${encodeURIComponent(artifactId)}`;
}
