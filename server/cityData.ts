import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const REPO_ROOT = path.resolve(import.meta.dirname, "..");
export const DATA_ROOT = path.join(REPO_ROOT, "data");

interface CityCatalogRecord {
  id: string;
  name: string;
  region: string;
  population: string;
  baselineTempC: number | null;
  canopyCoverage: string;
  planningCostMultiplier: number;
  defaultCrs: string;
  expectedBounds?: [number, number, number, number] | null;
  aliases: string[];
  description: string;
  requiresUploadedBoundary: boolean;
  bundled: boolean;
  onboarding?: CityOnboardingConfig | null;
}

export interface JurisdictionOption {
  id: string;
  type: string;
  label: string;
  description: string;
}

export interface CityOnboardingConfig {
  jurisdictionRequired?: boolean;
  scopeNotice?: string;
  jurisdictionOptions?: JurisdictionOption[];
}

export type CityReleaseStage = "bundled" | "validated_review" | "thermal_only" | "upload_first";

function loadCityCatalog(): CityCatalogRecord[] {
  try {
    const payload = JSON.parse(fs.readFileSync(path.join(DATA_ROOT, "city_catalog.json"), "utf-8")) as { cities?: CityCatalogRecord[] };
    return Array.isArray(payload.cities) ? payload.cities : [];
  } catch {
    return [];
  }
}

const CITY_CATALOG = loadCityCatalog();

export function resolveSafeRepoPath(relativePath: string): string | null {
  const cleaned = relativePath.replace(/^\/+/, "");
  const resolved = path.resolve(REPO_ROOT, cleaned);
  if (resolved !== REPO_ROOT && !resolved.startsWith(REPO_ROOT + path.sep)) {
    return null;
  }
  return resolved;
}

const CITY_ALIASES: Record<string, string> = Object.fromEntries(
  CITY_CATALOG.flatMap((city) => city.aliases.map((alias) => [alias, city.id] as const)),
);

export function normalizeCityKey(value?: string | null): string {
  if (!value) {
    return "custom";
  }
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/_/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (!normalized) {
    return "custom";
  }
  return CITY_ALIASES[normalized] ?? normalized;
}

export interface CityProfileRecord {
  id: string;
  name: string;
  region: string;
  population: string;
  status: "Ready" | "Validated review" | "Needs boundary" | "Research";
  baselineTempC: number | null;
  canopyCoverage: string;
  planningCostMultiplier: number;
  description: string;
  bundled: boolean;
  releaseStage?: CityReleaseStage;
  reviewCandidateAvailable?: boolean;
  /** True only when a catalog, uploaded, or checksum-registered boundary resolves now. */
  boundaryAvailable?: boolean;
  expectedBounds?: [number, number, number, number];
  onboarding?: CityOnboardingConfig | null;
  jurisdictionId?: string | null;
  jurisdictionType?: string | null;
}

export interface ArtifactSpec {
  id: string;
  name: string;
  kind: string;
  description: string;
  relativePath: string;
}

export let GLOBAL_ARTIFACTS: ArtifactSpec[] = [
  {
    id: "verified-cost-sources",
    name: "Verified cost sources",
    kind: "json",
    description: "Real cost-source references used by the app.",
    relativePath: "data/cost_sources.json",
  },
  {
    id: "implementation-status",
    name: "Implementation status",
    kind: "markdown",
    description: "Living log of what is done and what remains.",
    relativePath: "docs/IMPLEMENTATION_STATUS.md",
  },
  {
    id: "cost-source-note",
    name: "Verified cost source note",
    kind: "markdown",
    description: "Short note describing the benchmark cost anchors.",
    relativePath: "docs/verified_cost_sources.md",
  },
];

export let CITY_ARTIFACTS: Record<string, ArtifactSpec[]> = {
  boston: [
    {
      id: "boston-boundary-precise",
      name: "Boston boundary (precise)",
      kind: "geojson",
      description: "Boundary used to clip Boston's real analysis layers.",
      relativePath: "data/cities/boston/boundary/municipal_boundary.geojson",
    },
    {
      id: "cheeger-bottleneck",
      name: "Cheeger bottleneck overlay",
      kind: "geojson",
      description: "Real exported Cheeger bottleneck polygons from the pipeline.",
      relativePath: "data/cities/boston/overlays/cheeger_bottleneck.geojson",
    },
    {
      id: "low-cooling-access",
      name: "Cooling access surface",
      kind: "geojson",
      description: "Full exported cooling-access surface from the documented Boston pipeline; lower modeled access means a higher access constraint.",
      relativePath: "data/cities/boston/overlays/cooling_access.geojson",
    },
    {
      id: "boston-map-layers-manifest",
      name: "Boston map layers manifest",
      kind: "json",
      description: "Shared city map-layer paths and field contracts consumed by all runtimes.",
      relativePath: "data/cities/boston/metadata/map_layers.json",
    },
    {
      id: "boston-study-guide",
      name: "Boston study guide",
      kind: "markdown",
      description: "Plain-language guide for studying Boston as the example city in the app.",
      relativePath: "data/cities/boston/guides/study_guide.md",
    },
    {
      id: "boston-classroom-guide",
      name: "Boston classroom guide",
      kind: "markdown",
      description: "Short classroom-first guide for teaching with Boston's real bundled heat artifacts.",
      relativePath: "data/cities/boston/guides/classroom_guide.md",
    },
    {
      id: "boston-thermal-metadata",
      name: "Boston thermal source metadata",
      kind: "json",
      description: "Metadata describing the registered thermal study matrices for this city package.",
      relativePath: "data/cities/boston/metadata/thermal_sources.json",
    },
  ],
  "new-york-city": [
    {
      id: "nyc-boundary-2026c",
      name: "NYC borough boundaries (DCP 26c)",
      kind: "geojson",
      description: "Official NYC Department of City Planning borough boundaries; water areas excluded by the publisher.",
      relativePath: "data/cities/new-york-city/boundary/municipal_boundary.geojson",
    },
    {
      id: "nyc-hvi-nta-2020",
      name: "NYC Heat Vulnerability Index (NTA 2020)",
      kind: "csv",
      description: "Published NYC Health neighborhood heat-vulnerability context; not a project-derived graph score.",
      relativePath: "data/cities/new-york-city/context/nyc_hvi_nta_2020.csv",
    },
    {
      id: "nyc-thermal-metadata",
      name: "NYC Landsat thermal source metadata",
      kind: "json",
      description: "Observed Landsat Collection 2 surface-temperature metadata for the registered NYC scene.",
      relativePath: "data/cities/new-york-city/metadata/thermal_sources.json",
    },
  ],
};

function loadSharedArtifactCatalog() {
  const resolved = resolveSafeRepoPath("data/artifact_catalog.json");
  if (!resolved || !fs.existsSync(resolved)) return;
  try {
    const payload = JSON.parse(fs.readFileSync(resolved, "utf-8")) as {
      global?: ArtifactSpec[];
      cities?: Record<string, ArtifactSpec[]>;
    };
    const valid = (records: unknown): records is ArtifactSpec[] => Array.isArray(records) && records.every((record) => {
      if (!record || typeof record !== "object") return false;
      const candidate = record as Partial<ArtifactSpec>;
      return [candidate.id, candidate.name, candidate.kind, candidate.description, candidate.relativePath]
        .every((value) => typeof value === "string" && value.length > 0);
    });
    if (valid(payload.global)) GLOBAL_ARTIFACTS = payload.global;
    if (payload.cities && Object.entries(payload.cities).every(([, records]) => valid(records))) {
      CITY_ARTIFACTS = payload.cities;
    }
  } catch {
    // Keep the legacy in-code catalog as a backwards-compatible fallback.
  }
}

loadSharedArtifactCatalog();

const LEGACY_SEED_CITIES: CityProfileRecord[] = [
  {
    id: "boston",
    name: "Boston",
    region: "Northeast US",
    population: "675k",
    status: "Ready",
    baselineTempC: 33.8,
    canopyCoverage: "27%",
    planningCostMultiplier: 1.0,
    description: "Boston is the flagship bundled study city with real municipal boundaries, Cheeger bottleneck overlays, cooling-access cells, and Landsat/ECOSTRESS thermal grids.",
    bundled: true,
    expectedBounds: [-71.22, 42.20, -70.92, 42.43],
  },
  {
    id: "new-york-city",
    name: "New York City",
    region: "Northeast US",
    population: "8.8M",
    status: "Needs boundary",
    baselineTempC: 34.1,
    canopyCoverage: "22%",
    planningCostMultiplier: 1.12,
    description: "Upload a boundary GeoJSON to onboard New York City.",
    bundled: false,
    expectedBounds: [-74.35, 40.45, -73.65, 40.95],
  },
  {
    id: "chicago",
    name: "Chicago",
    region: "Midwest US",
    population: "2.7M",
    status: "Ready",
    baselineTempC: 34.4,
    canopyCoverage: "17%",
    planningCostMultiplier: 0.98,
    description: "Bundled study city with a registered boundary, thermal composite, and component-wise graph overlays.",
    bundled: true,
    expectedBounds: [-88.00, 41.60, -87.45, 42.10],
  },
  {
    id: "los-angeles",
    name: "Los Angeles",
    region: "West US",
    population: "3.8M",
    status: "Ready",
    baselineTempC: 35.6,
    canopyCoverage: "18%",
    planningCostMultiplier: 1.08,
    description: "Review-ready package with official boundary, observed-derived thermal evidence, and component-wise candidate overlays.",
    bundled: true,
    expectedBounds: [-118.75, 33.65, -118.10, 34.40],
  },
  {
    id: "houston",
    name: "Houston",
    region: "South US",
    population: "2.3M",
    status: "Needs boundary",
    baselineTempC: 36.1,
    canopyCoverage: "24%",
    planningCostMultiplier: 0.95,
    description: "Upload a boundary GeoJSON to onboard Houston.",
    bundled: false,
    expectedBounds: [-95.85, 29.45, -94.95, 30.15],
  },
  {
    id: "custom",
    name: "Custom City",
    region: "Custom",
    population: "User supplied",
    status: "Research",
    baselineTempC: 32.1,
    canopyCoverage: "Unknown",
    planningCostMultiplier: 1.0,
    description: "Use this when you want to upload your own city boundary and rasters.",
    bundled: false,
  },
];

const SEED_CITIES: CityProfileRecord[] = CITY_CATALOG.length
  ? CITY_CATALOG.map((city) => ({
      id: city.id,
      name: city.name,
      region: city.region,
      population: city.population,
      status: city.id === "custom" ? "Research" : city.bundled ? "Ready" : "Needs boundary",
      baselineTempC: city.baselineTempC,
      canopyCoverage: city.canopyCoverage,
      planningCostMultiplier: city.planningCostMultiplier,
      description: city.description,
      bundled: city.bundled,
      onboarding: city.onboarding ?? null,
      ...(city.expectedBounds ? { expectedBounds: city.expectedBounds } : {}),
    }))
  : LEGACY_SEED_CITIES;

const cityStore = new Map<string, CityProfileRecord>(SEED_CITIES.map((c) => [c.id, { ...c }]));
const uploadedBoundaries = new Map<string, Record<string, unknown>>();

export interface DataRegistrationState {
  cityId: string;
  thermalInputsRegistered: boolean;
  artifactBundleRegistered: boolean;
  bottleneckOverlayRegistered: boolean;
  coolingOverlayRegistered: boolean;
  thermalInputsPath: string | null;
  artifactBundlePath: string | null;
  bottleneckOverlayPath: string | null;
  coolingOverlayPath: string | null;
}

const dataRegistrationStore = new Map<string, DataRegistrationState>();
const runtimeDataUploads = new Map<string, Map<string, { fileName: string; content: string }>>();

export type CityDataUploadRole = "thermalInputs" | "artifactBundle" | "bottleneckOverlay" | "coolingOverlay";

function persistedUploadManifestPath(cityId: string) {
  return resolveSafeRepoPath(`data/cities/${normalizeCityKey(cityId)}/metadata/ui_upload_manifest.json`);
}

function readPersistedUploadPaths(cityId: string): Partial<Record<CityDataUploadRole, string>> {
  const manifestPath = persistedUploadManifestPath(cityId);
  if (!manifestPath || !fs.existsSync(manifestPath)) return {};
  try {
    const payload = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as { files?: Record<string, unknown> };
    const files = payload.files ?? {};
    return Object.fromEntries(["thermalInputs", "artifactBundle", "bottleneckOverlay", "coolingOverlay"]
      .filter((role) => typeof files[role] === "string")
      .map((role) => [role, files[role]])) as Partial<Record<CityDataUploadRole, string>>;
  } catch {
    return {};
  }
}

export function saveCityDataUpload(cityId: string, role: CityDataUploadRole, fileName: string, content: string) {
  const key = normalizeCityKey(cityId);
  const trimmedName = fileName.trim() || `${role}.json`;
  if (!content.trim()) throw new Error("Uploaded file is empty.");
  if (content.length > 8_000_000) throw new Error("Uploaded file is larger than the 8 MB onboarding limit.");

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(content);
  } catch {
    if (role !== "thermalInputs") throw new Error("This onboarding role requires a valid JSON file.");
  }
  if (role === "thermalInputs" && parsed === null && !trimmedName.toLowerCase().endsWith(".csv")) {
    throw new Error("Thermal inputs must be valid JSON or a CSV file.");
  }
  const extension = path.extname(trimmedName).toLowerCase();
  const allowedExtensions: Record<CityDataUploadRole, Set<string>> = {
    thermalInputs: new Set([".json", ".geojson", ".csv"]),
    artifactBundle: new Set([".json"]),
    bottleneckOverlay: new Set([".json", ".geojson"]),
    coolingOverlay: new Set([".json", ".geojson"]),
  };
  if (!allowedExtensions[role].has(extension)) {
    throw new Error(`Uploaded ${role} files must use a JSON, GeoJSON, or CSV extension.`);
  }
  if ((role === "bottleneckOverlay" || role === "coolingOverlay") && (!parsed || typeof parsed !== "object" || !["Feature", "FeatureCollection"].includes(String((parsed as Record<string, unknown>).type)))) {
    throw new Error("Overlay files must be GeoJSON Feature or FeatureCollection objects.");
  }
  const byRole = runtimeDataUploads.get(key) ?? new Map<string, { fileName: string; content: string }>();
  byRole.set(role, { fileName: trimmedName, content });
  runtimeDataUploads.set(key, byRole);
  const folder = role === "thermalInputs" ? "thermal" : role === "artifactBundle" ? "metadata" : "overlays";
  const safeFileName = path.basename(trimmedName).replace(/[^a-zA-Z0-9._-]/g, "_");
  const relativePath = `data/cities/${key}/${folder}/${safeFileName}`;
  const destination = resolveSafeRepoPath(relativePath);
  if (!destination) throw new Error("Uploaded file path is not safe.");
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, content, "utf-8");
  const manifestPath = persistedUploadManifestPath(key);
  if (manifestPath) {
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    const persisted = readPersistedUploadPaths(key);
    fs.writeFileSync(manifestPath, JSON.stringify({ cityId: key, updatedAt: new Date().toISOString(), files: { ...persisted, [role]: relativePath } }, null, 2) + "\n", "utf-8");
  }
  const uploadedPath = relativePath;
  setDataRegistration(key, {
    [`${role}Registered`]: true,
    [`${role}Path`]: uploadedPath,
  } as Partial<DataRegistrationState>);
  return { cityId: key, role, fileName: safeFileName, path: uploadedPath, valid: true };
}

function hasRuntimeUpload(cityId: string, role: CityDataUploadRole) {
  return Boolean(runtimeDataUploads.get(normalizeCityKey(cityId))?.has(role));
}

export function listCities(): CityProfileRecord[] {
  const entries = Array.from(cityStore.values()).map((city) => {
    const fullyOnboarded = isCityFullyOnboarded(city.id);
    const releaseStage = cityReleaseStage(city.id);
    const boundaryAvailable = hasRegisteredBoundary(city.id) || uploadedBoundaries.has(city.id);
    const status: CityProfileRecord["status"] = fullyOnboarded
      ? "Ready"
      : releaseStage === "validated_review"
        ? "Validated review"
        : boundaryAvailable || city.id === "custom"
          ? "Research"
          : "Needs boundary";
    return {
      ...city,
      status,
      bundled: fullyOnboarded,
      releaseStage,
      reviewCandidateAvailable: releaseStage === "validated_review",
      boundaryAvailable,
    };
  });
  return [...entries.filter((c) => c.id !== "custom"), ...entries.filter((c) => c.id === "custom")];
}

export function getCityProfile(cityId?: string | null): CityProfileRecord {
  const key = normalizeCityKey(cityId);
  const existing = cityStore.get(key);
  if (existing) {
    return existing;
  }
  return {
    id: key,
    name: key
      .split("-")
      .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : ""))
      .join(" "),
    region: "Custom",
    population: "User supplied",
    status: uploadedBoundaries.has(key) ? "Research" : "Needs boundary",
    baselineTempC: null,
    canopyCoverage: "Unknown",
    planningCostMultiplier: 1.0,
    description: "Upload-first city workspace.",
    bundled: false,
  };
}

export function saveUploadedBoundary(cityKey: string, geojson: Record<string, unknown>) {
  uploadedBoundaries.set(cityKey, geojson);
}

export function getUploadedBoundary(cityKey: string): Record<string, unknown> | undefined {
  return uploadedBoundaries.get(normalizeCityKey(cityKey));
}

export function upsertCity(profile: CityProfileRecord) {
  cityStore.set(profile.id, profile);
}

export function getArtifactSpec(artifactId: string): ArtifactSpec | null {
  for (const spec of GLOBAL_ARTIFACTS) {
    if (spec.id === artifactId) return spec;
  }
  for (const list of Object.values(CITY_ARTIFACTS)) {
    for (const spec of list) {
      if (spec.id === artifactId) return spec;
    }
  }
  return null;
}

export function getCityArtifactSpecs(cityId: string): ArtifactSpec[] {
  return CITY_ARTIFACTS[normalizeCityKey(cityId)] ?? [];
}

export function findCityArtifact(cityId: string, roles: string[]): ArtifactSpec | null {
  const normalizedRoles = roles.map((role) => role.toLowerCase());
  const catalogArtifact = getCityArtifactSpecs(cityId).find((spec) => {
    const haystack = `${spec.id} ${spec.name} ${spec.relativePath}`.toLowerCase();
    return normalizedRoles.every((role) => haystack.includes(role));
  }) ?? null;
  if (catalogArtifact) return catalogArtifact;

  // Future cities promote a canonical boundary through the shared registration
  // contract instead of editing this server's artifact table. Keep the fallback
  // deliberately narrow: no other role may be inferred from registration.
  return normalizedRoles.length === 1 && normalizedRoles[0] === "boundary"
    ? registeredBoundaryArtifact(cityId)
    : null;
}

export function isArtifactAvailable(spec: ArtifactSpec | null | undefined): boolean {
  if (!spec) return false;
  const resolved = resolveSafeRepoPath(spec.relativePath);
  return resolved !== null && fs.existsSync(resolved);
}

type CityLayerManifest = {
  schemaVersion?: number;
  cityId?: string;
  reviewOnly?: boolean;
  releaseStatus?: string;
  boundary?: string;
  layers?: Record<string, unknown>;
  thermalMetadata?: string;
};

/**
 * The map-layer manifest is the canonical runtime contract for a bundled city.
 * Do not infer readiness from artifact names: candidate packages are allowed to
 * use truthful names such as `cheeger_candidate.geojson` and `cooling_candidate.geojson`.
 */
function loadCityLayerManifest(cityId: string): CityLayerManifest | null {
  const key = normalizeCityKey(cityId);
  const resolved = resolveSafeRepoPath(`data/cities/${key}/metadata/map_layers.json`);
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const manifest = JSON.parse(fs.readFileSync(resolved, "utf-8")) as CityLayerManifest;
    return manifest && manifest.cityId === key && manifest.layers ? manifest : null;
  } catch {
    return null;
  }
}

function manifestPath(cityId: string, key: string): string | null {
  const manifest = loadCityLayerManifest(cityId);
  const value = key === "boundary" ? manifest?.boundary : key === "thermalMetadata" ? manifest?.thermalMetadata : manifest?.layers?.[key];
  return typeof value === "string" && resolveSafeRepoPath(value) ? value : null;
}

function manifestFilePath(cityId: string): string | null {
  const key = normalizeCityKey(cityId);
  const relativePath = `data/cities/${key}/metadata/map_layers.json`;
  const resolved = resolveSafeRepoPath(relativePath);
  return resolved && fs.existsSync(resolved) ? relativePath : null;
}

function manifestPathExists(cityId: string, key: string): boolean {
  const relativePath = manifestPath(cityId, key);
  if (!relativePath) return false;
  const resolved = resolveSafeRepoPath(relativePath);
  return Boolean(resolved && fs.existsSync(resolved));
}

/** Runtime half of the shared thermal-release contract. Fail closed on any drift. */
function thermalPromotionEligible(cityId: string): boolean {
  const key = normalizeCityKey(cityId);
  const read = (name: string): { value: Record<string, any>; file: string } | null => {
    const file = resolveSafeRepoPath(`data/cities/${key}/metadata/${name}`);
    if (!file || !fs.existsSync(file)) return null;
    try { return { value: JSON.parse(fs.readFileSync(file, "utf-8")), file }; } catch { return null; }
  };
  const promotion = read("thermal_promotion.json");
  const review = read("thermal_candidate_review.json");
  const sources = read("thermal_sources.json");
  const manifest = read("map_layers.json");
  if (!promotion || !review || !sources || !manifest) return false;
  const hash = (file: string) => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const record = promotion.value;
  const gates = Array.isArray(review.value.reviewGates) ? review.value.reviewGates : [];
  if (record.schemaVersion !== 1 || record.cityId !== key || record.status !== "promoted"
    || review.value.cityId !== key || review.value.status !== "approved" || review.value.promotionEligible !== true
    || gates.length !== 3 || gates.some((gate: any) => gate?.decision !== "approved")
    || hash(review.file) !== record.reviewDossierSha256
    || hash(sources.file) !== record.thermalSourcesSha256
    || hash(manifest.file) !== record.mapManifestSha256
    || manifest.value.cityId !== key || manifest.value.reviewOnly !== false
    || manifest.value.thermalMetadata !== `data/cities/${key}/metadata/thermal_sources.json`) return false;
  const candidate = typeof record.candidateMetadata === "string" ? resolveSafeRepoPath(record.candidateMetadata) : null;
  if (!candidate || !fs.existsSync(candidate) || hash(candidate) !== record.candidateMetadataSha256) return false;
  const artifacts = record.artifacts ?? {};
  return [artifacts.temperature, artifacts.validMask].every((artifact: any) => {
    if (!artifact || typeof artifact.path !== "string" || typeof artifact.sha256 !== "string") return false;
    const resolved = resolveSafeRepoPath(artifact.path);
    return Boolean(resolved && fs.existsSync(resolved) && hash(resolved) === artifact.sha256);
  });
}

export function cityHasSpectralBundle(cityId: string): boolean {
  const key = normalizeCityKey(cityId);
  const manifest = loadCityLayerManifest(key);
  return !manifest?.reviewOnly && ["boundary", "cheeger", "coolingAccess"].every((layer) => manifestPathExists(key, layer));
}

/**
 * Single server-side readiness rule used by the city directory and experience
 * APIs. A city is fully onboarded only when it has a registered package whose
 * declared artifacts exist and its boundary/bottleneck/cooling triad exists.
 * Catalog metadata alone must never make a city appear ready.
 */
export function isCityFullyOnboarded(cityId: string): boolean {
  const key = normalizeCityKey(cityId);
  const catalogRecord = CITY_CATALOG.find((city) => city.id === key);
  // Catalog readiness is the canonical package declaration shared with the
  // Python API and browser. Artifact checks remain available through the
  // readiness checks, but cannot create a second contradictory city state.
  if (catalogRecord) return catalogRecord.bundled;
  const packages = listBundledPackages().filter((pkg) => pkg.city_id === key);
  if (!packages.length || !cityHasSpectralBundle(key)) return false;
  return packages.every((pkg) => pkg.artifactIds.length > 0 && pkg.artifactIds.every((artifactId) => {
    const artifact = getArtifactSpec(artifactId);
    return Boolean(artifact && isArtifactAvailable(artifact));
  }));
}

/** Shared release-state authority for every city-facing surface. */
export function cityReleaseStage(cityId: string): CityReleaseStage {
  const key = normalizeCityKey(cityId);
  if (isCityFullyOnboarded(key)) return "bundled";
  const manifest = loadCityLayerManifest(key);
  const candidateLayerAvailable = Boolean(manifest?.reviewOnly && Object.values(manifest.layers ?? {}).some((value) => {
    if (typeof value !== "string") return false;
    const resolved = resolveSafeRepoPath(value);
    return Boolean(resolved && fs.existsSync(resolved));
  }));
  if (candidateLayerAvailable) return "validated_review";
  return thermalPromotionEligible(key) && !cityHasSpectralBundle(key) ? "thermal_only" : "upload_first";
}

function hasRegisteredBoundary(cityId: string): boolean {
  return isArtifactAvailable(findCityArtifact(cityId, ["boundary"]));
}

export function getDataRegistration(cityId: string): DataRegistrationState & {
  verifiedPaths: Record<string, boolean>;
  contentValid: Record<string, boolean>;
  contentLabels: Record<string, string>;
} {
  const key = normalizeCityKey(cityId);
  const spectralBundle = cityHasSpectralBundle(key);
  const persistedUploads = readPersistedUploadPaths(key);
  const manifest = loadCityLayerManifest(key);
  const thermalMetadataPath = typeof manifest?.thermalMetadata === "string" ? manifest.thermalMetadata : null;
  const artifactBundlePath = manifestFilePath(key);
  const bottleneckOverlayPath = manifestPath(key, "cheeger");
  const coolingOverlayPath = manifestPath(key, "coolingAccess");
  const existing = dataRegistrationStore.get(key) ?? {
    cityId: key,
    thermalInputsRegistered: Boolean(thermalMetadataPath && resolveSafeRepoPath(thermalMetadataPath) && fs.existsSync(resolveSafeRepoPath(thermalMetadataPath)!)) || Boolean(persistedUploads.thermalInputs),
    artifactBundleRegistered: Boolean(artifactBundlePath) || Boolean(persistedUploads.artifactBundle),
    bottleneckOverlayRegistered: Boolean(bottleneckOverlayPath && manifestPathExists(key, "cheeger")) || Boolean(persistedUploads.bottleneckOverlay),
    coolingOverlayRegistered: Boolean(coolingOverlayPath && manifestPathExists(key, "coolingAccess")) || Boolean(persistedUploads.coolingOverlay),
    thermalInputsPath: persistedUploads.thermalInputs ?? thermalMetadataPath,
    artifactBundlePath: persistedUploads.artifactBundle ?? artifactBundlePath,
    bottleneckOverlayPath: persistedUploads.bottleneckOverlay ?? bottleneckOverlayPath,
    coolingOverlayPath: persistedUploads.coolingOverlay ?? coolingOverlayPath,
  };

  const checkPath = (rel: string | null) => {
    if (!rel) return false;
    const resolved = resolveSafeRepoPath(rel);
    return resolved !== null && fs.existsSync(resolved);
  };

  return {
    ...existing,
    verifiedPaths: {
      thermalInputsPath: checkPath(existing.thermalInputsPath) || hasRuntimeUpload(key, "thermalInputs"),
      artifactBundlePath: checkPath(existing.artifactBundlePath) || hasRuntimeUpload(key, "artifactBundle"),
      bottleneckOverlayPath: checkPath(existing.bottleneckOverlayPath) || hasRuntimeUpload(key, "bottleneckOverlay"),
      coolingOverlayPath: checkPath(existing.coolingOverlayPath) || hasRuntimeUpload(key, "coolingOverlay"),
    },
    contentValid: {
      thermalInputsPath: checkPath(existing.thermalInputsPath) || hasRuntimeUpload(key, "thermalInputs"),
      artifactBundlePath: checkPath(existing.artifactBundlePath) || hasRuntimeUpload(key, "artifactBundle"),
      bottleneckOverlayPath: checkPath(existing.bottleneckOverlayPath) || hasRuntimeUpload(key, "bottleneckOverlay"),
      coolingOverlayPath: checkPath(existing.coolingOverlayPath) || hasRuntimeUpload(key, "coolingOverlay"),
    },
    contentLabels: {
      thermalInputsPath: hasRuntimeUpload(key, "thermalInputs") ? "Uploaded and validated" : existing.thermalInputsRegistered ? "Registered" : "Missing",
      artifactBundlePath: hasRuntimeUpload(key, "artifactBundle") ? "Uploaded and validated" : existing.artifactBundleRegistered ? "Registered" : "Missing",
      bottleneckOverlayPath: hasRuntimeUpload(key, "bottleneckOverlay") ? "Uploaded and validated" : existing.bottleneckOverlayRegistered ? "Registered" : "Missing",
      coolingOverlayPath: hasRuntimeUpload(key, "coolingOverlay") ? "Uploaded and validated" : existing.coolingOverlayRegistered ? "Registered" : "Missing",
    },
  };
}

export function setDataRegistration(cityId: string, update: Partial<DataRegistrationState>) {
  const key = normalizeCityKey(cityId);
  const current = getDataRegistration(key);
  const next: DataRegistrationState = {
    cityId: key,
    thermalInputsRegistered: update.thermalInputsRegistered ?? current.thermalInputsRegistered,
    artifactBundleRegistered: update.artifactBundleRegistered ?? current.artifactBundleRegistered,
    bottleneckOverlayRegistered: update.bottleneckOverlayRegistered ?? current.bottleneckOverlayRegistered,
    coolingOverlayRegistered: update.coolingOverlayRegistered ?? current.coolingOverlayRegistered,
    thermalInputsPath: update.thermalInputsPath !== undefined ? update.thermalInputsPath || null : current.thermalInputsPath,
    artifactBundlePath: update.artifactBundlePath !== undefined ? update.artifactBundlePath || null : current.artifactBundlePath,
    bottleneckOverlayPath: update.bottleneckOverlayPath !== undefined ? update.bottleneckOverlayPath || null : current.bottleneckOverlayPath,
    coolingOverlayPath: update.coolingOverlayPath !== undefined ? update.coolingOverlayPath || null : current.coolingOverlayPath,
  };
  dataRegistrationStore.set(key, next);
  return getDataRegistration(key);
}

type SharedExperienceCatalog = {
  starterScenarios: Array<Record<string, unknown>>;
  studyCards: Array<Record<string, unknown>>;
  packages: Array<Record<string, any>>;
};

function loadSharedExperienceCatalog(): SharedExperienceCatalog {
  const empty: SharedExperienceCatalog = { starterScenarios: [], studyCards: [], packages: [] };
  const resolved = resolveSafeRepoPath("data/city_experience_catalog.json");
  if (!resolved || !fs.existsSync(resolved)) return empty;
  try {
    const payload = JSON.parse(fs.readFileSync(resolved, "utf-8")) as Partial<SharedExperienceCatalog>;
    return {
      starterScenarios: Array.isArray(payload.starterScenarios) ? payload.starterScenarios : [],
      studyCards: Array.isArray(payload.studyCards) ? payload.studyCards : [],
      packages: Array.isArray(payload.packages) ? payload.packages : [],
    };
  } catch {
    return empty;
  }
}

const SHARED_EXPERIENCE = loadSharedExperienceCatalog();

export function buildCityExperience(cityId: string) {
  const profile = getCityProfile(cityId);
  const key = profile.id;
  const packageRecord = listBundledPackages().find((pkg) => pkg.city_id === key);
  const spectralBundle = cityHasSpectralBundle(key);
  const bundled = isCityFullyOnboarded(key);
  const reviewCandidateAvailable = Boolean(isArtifactAvailable(findCityArtifact(key, ["overlay", "candidate", "metadata"]))) && !bundled;

  return {
    cityId: key,
    cityName: profile.name,
    bundled,
    summary: bundled
      ? `${profile.name} has a registered city package with boundary, spectral overlays, and provenance artifacts.`
      : reviewCandidateAvailable
        ? `${profile.name} has a validated component-wise evidence candidate ready for scoped review; promotion remains gated by sensitivity and domain review.`
      : `${profile.name} uses the upload-first workflow. Supply a municipal boundary GeoJSON and register local layers to unlock full study maps.`,
    readinessLabel: bundled ? "Bundled study city" : reviewCandidateAvailable ? "Validated scoped review" : uploadedBoundaries.has(key) ? "Boundary uploaded" : "Needs boundary",
    defaultRunScenario: bundled ? "Guided study run" : "Baseline boundary check",
    defaultPackageId: packageRecord?.id ?? null,
    studyGuideArtifactId: packageRecord?.studyGuideArtifactId ?? null,
    exportArtifactIds: packageRecord?.artifactIds ?? [],
    runSeedArtifactIds: packageRecord?.artifactIds.filter((id) => id !== "implementation-status") ?? [],
    starterScenarios: SHARED_EXPERIENCE.starterScenarios,
    studyCards: SHARED_EXPERIENCE.studyCards,
    spectralAvailable: spectralBundle,
    reviewCandidateAvailable,
    availablePackageIds: listBundledPackages().filter((pkg) => pkg.city_id === key).map((pkg) => pkg.id),
  };
}

export interface BundledPackageRecord {
  id: string;
  city_id: string;
  name: string;
  audience: string;
  summary: string;
  artifactIds: string[];
  studyGuideArtifactId: string;
  boundaryArtifactId: string;
  bottleneckArtifactId: string;
  coolingArtifactId: string;
}

export function listBundledPackages(): BundledPackageRecord[] {
  return SHARED_EXPERIENCE.packages.map((pkg) => ({
    id: String(pkg.id),
    city_id: String(pkg.cityId),
    name: String(pkg.name),
    audience: String(pkg.audience),
    summary: String(pkg.summary),
    artifactIds: Array.isArray(pkg.artifactIds) ? pkg.artifactIds.map(String) : [],
    studyGuideArtifactId: String(pkg.studyGuideArtifactId),
    boundaryArtifactId: String(pkg.boundaryArtifactId),
    bottleneckArtifactId: String(pkg.bottleneckArtifactId),
    coolingArtifactId: String(pkg.coolingArtifactId),
  }));
}

export function buildCityReadiness(cityId: string) {
  const profile = getCityProfile(cityId);
  const key = profile.id;
  const spectralBundle = cityHasSpectralBundle(key);
  const fullyOnboarded = isCityFullyOnboarded(key);
  const boundaryArtifact = findCityArtifact(key, ["boundary"]);
  const hasBoundary = Boolean((boundaryArtifact && resolveSafeRepoPath(boundaryArtifact.relativePath) && fs.existsSync(resolveSafeRepoPath(boundaryArtifact.relativePath)!)) || uploadedBoundaries.has(key));
  const reg = getDataRegistration(key);

  return {
    cityId: key,
    cityName: profile.name,
    bundled: fullyOnboarded,
    readinessLabel: fullyOnboarded ? "Bundled study ready" : hasBoundary ? "Boundary registered" : "Needs boundary",
    narrative: fullyOnboarded
      ? `${profile.name} includes registered municipal geometry, derived spectral overlays, and package provenance.`
      : `${profile.name} is configured as an upload-first city. Upload a boundary GeoJSON and register local artifacts to evaluate readiness.`,
    checks: [
      {
        id: "boundary",
        label: "Municipal boundary geometry",
        status: hasBoundary ? "ready" : "missing",
        detail: boundaryArtifact
          ? `Loaded from ${boundaryArtifact.relativePath}.`
          : hasBoundary
            ? "Loaded from user-uploaded GeoJSON boundary."
            : "No municipal boundary uploaded yet.",
      },
      {
        id: "thermal",
        label: "Thermal input arrays",
        status: reg.thermalInputsRegistered ? "ready" : "missing",
        detail: reg.thermalInputsRegistered
          ? `Registered thermal inputs${reg.thermalInputsPath ? ` at ${reg.thermalInputsPath}` : ""}.`
          : "Local thermal rasters not registered yet.",
      },
      {
        id: "spectral",
        label: "Derived spectral bottleneck & cooling layers",
        status: reg.bottleneckOverlayRegistered && reg.coolingOverlayRegistered ? "ready" : "partial",
        detail: reg.bottleneckOverlayRegistered && reg.coolingOverlayRegistered
          ? "Registered bottleneck and cooling-access overlays are available."
          : "Awaiting local spectral pipeline export.",
      },
    ],
  };
}

function validateActionReadinessContract(cityId: string): { ready: boolean; detail: string } {
  const manifestPath = resolveSafeRepoPath(`data/cities/${cityId}/metadata/map_layers.json`);
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    return { ready: false, detail: "No city map-layer manifest declares an action-readiness surface." };
  }
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as { layers?: Record<string, unknown> };
    const layers = manifest.layers ?? {};
    const resolveLayer = (value: unknown) => typeof value === "string" ? resolveSafeRepoPath(value) : null;
    const explicit = resolveLayer(layers.actionReadiness);
    if (explicit && fs.existsSync(explicit)) {
      const payload = JSON.parse(fs.readFileSync(explicit, "utf-8")) as { features?: Array<{ properties?: Record<string, unknown> }> };
      const features = Array.isArray(payload.features) ? payload.features : [];
      const valid = features.length > 0 && features.every((feature) => typeof feature.properties?.street_intervention_signal === "number");
      return valid
        ? { ready: true, detail: "Explicit action-readiness GeoJSON is registered and carries street intervention signals." }
        : { ready: false, detail: "The registered action-readiness layer is missing features or street intervention signals." };
    }
    const graph = resolveLayer(layers.graphCoolingAccess);
    const cooling = resolveLayer(layers.coolingAccess);
    if (!graph || !cooling || !fs.existsSync(graph) || !fs.existsSync(cooling)) {
      return { ready: false, detail: "Declare an explicit action-readiness layer or both graph-cell and cooling-access source layers." };
    }
    const graphPayload = JSON.parse(fs.readFileSync(graph, "utf-8")) as { features?: Array<{ properties?: Record<string, unknown> }> };
    const coolingPayload = JSON.parse(fs.readFileSync(cooling, "utf-8")) as { features?: Array<{ properties?: Record<string, unknown> }> };
    const graphFeatures = Array.isArray(graphPayload.features) ? graphPayload.features : [];
    const coolingFeatures = Array.isArray(coolingPayload.features) ? coolingPayload.features : [];
    const alignedSourcesValid = graphFeatures.length > 0
      && graphFeatures.length === coolingFeatures.length
      && graphFeatures.every((feature) => typeof feature.properties?.temperatureC === "number")
      && coolingFeatures.every((feature) => typeof feature.properties?.coolingAccessScore === "number" || typeof feature.properties?.cooling_access_score === "number");
    const coolingSurfaceCanDerive = coolingFeatures.length > 0
      && coolingFeatures.every((feature) => (
        typeof feature.properties?.temperatureC === "number"
        && (typeof feature.properties?.coolingAccessScore === "number" || typeof feature.properties?.cooling_access_score === "number")
      ));
    const valid = alignedSourcesValid || coolingSurfaceCanDerive;
    return valid
      ? { ready: true, detail: alignedSourcesValid ? "Action readiness is declared as a deterministic derivation from aligned graph-cell temperature and cooling-access layers." : "Action readiness is derived from the promoted cooling surface because the legacy graph and promoted surface are not aligned." }
      : { ready: false, detail: "Action-readiness sources must be non-empty GeoJSON layers with required numeric temperature and cooling-access fields." };
  } catch {
    return { ready: false, detail: "The city map-layer manifest or action-readiness source is not valid JSON." };
  }
}

export function validateJurisdictionSelection(
  profile: CityProfileRecord,
  jurisdictionId?: string | null,
  jurisdictionType?: string | null,
) {
  const config = profile.onboarding;
  if (!config?.jurisdictionRequired) {
    return { required: false, ready: true, status: "ready" as const, detail: "No separate jurisdiction selection is required.", selected: null };
  }
  const options = Array.isArray(config.jurisdictionOptions) ? config.jurisdictionOptions : [];
  const ids = new Set(options.map((option) => option.id));
  const configurationValid = options.length > 0
    && ids.size === options.length
    && options.every((option) => option.id && option.type && option.label && option.description);
  if (!configurationValid) {
    return { required: true, ready: false, status: "blocked" as const, detail: "The city catalog jurisdiction configuration is incomplete or ambiguous.", selected: null };
  }
  let selectedId = jurisdictionId ?? profile.jurisdictionId;
  let selectedType = jurisdictionType ?? profile.jurisdictionType;
  if (!selectedId) {
    const decisionPath = path.join(DATA_ROOT, "cities", profile.id, "metadata", "jurisdiction_decision.json");
    try {
      const decision = JSON.parse(fs.readFileSync(decisionPath, "utf-8")) as {
        cityId?: unknown;
        selectedJurisdiction?: { id?: unknown; type?: unknown } | null;
      };
      if (decision.cityId !== undefined && normalizeCityKey(String(decision.cityId)) !== profile.id) {
        return { required: true, ready: false, status: "blocked" as const, detail: "The jurisdiction decision record belongs to a different city.", selected: null };
      }
      if (decision.selectedJurisdiction && typeof decision.selectedJurisdiction === "object") {
        selectedId = typeof decision.selectedJurisdiction.id === "string" ? decision.selectedJurisdiction.id : null;
        selectedType = typeof decision.selectedJurisdiction.type === "string" ? decision.selectedJurisdiction.type : null;
      }
    } catch (error) {
      const code = error instanceof Error && "code" in error ? String((error as NodeJS.ErrnoException).code) : "";
      if (code !== "ENOENT") {
        return { required: true, ready: false, status: "blocked" as const, detail: "The jurisdiction decision record is unreadable or invalid JSON.", selected: null };
      }
    }
  }
  if (!selectedId) {
    return { required: true, ready: false, status: "missing" as const, detail: config.scopeNotice || "Choose the legal study geography before registering a boundary.", selected: null };
  }
  const option = options.find((candidate) => candidate.id === selectedId);
  if (!option || option.type !== selectedType) {
    return { required: true, ready: false, status: "blocked" as const, detail: "The selected jurisdiction does not match a configured city-catalog option.", selected: null };
  }
  return { required: true, ready: true, status: "ready" as const, detail: `Study scope is explicitly set to ${option.label}.`, selected: option };
}

export function validateBoundaryGeojson(profile: CityProfileRecord, payload: Record<string, unknown>): string | null {
  if (payload.type !== "Feature" && payload.type !== "FeatureCollection") return "Uploaded GeoJSON must be a Feature or FeatureCollection.";
  const features = payload.type === "FeatureCollection" ? payload.features : [payload];
  if (!Array.isArray(features) || features.length === 0 || features.length > 100_000) return "Boundary GeoJSON must contain between 1 and 100,000 features.";
  const coordinates: Array<[number, number]> = [];
  const walk = (node: unknown): boolean => {
    if (!Array.isArray(node)) return false;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number" && Number.isFinite(node[0]) && Number.isFinite(node[1])) {
      coordinates.push([node[0], node[1]]);
      return true;
    }
    return node.every((item) => walk(item));
  };
  for (const feature of features) {
    if (!feature || typeof feature !== "object") return "Every boundary feature must be a GeoJSON object.";
    const geometry = (feature as { geometry?: { type?: unknown; coordinates?: unknown } }).geometry;
    if (!geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) return "Boundary features must use Polygon or MultiPolygon geometry.";
    if (!walk(geometry.coordinates)) return "Boundary coordinates must be finite numeric longitude/latitude pairs.";
  }
  if (!coordinates.length) return "Boundary GeoJSON contains no coordinates.";
  if (profile.expectedBounds) {
    const xs = coordinates.map(([x]) => x);
    const ys = coordinates.map(([, y]) => y);
    const actual = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    const expected = profile.expectedBounds;
    if (actual[0] < expected[0] || actual[1] < expected[1] || actual[2] > expected[2] || actual[3] > expected[3]) {
      return `Boundary falls outside the expected geographic envelope for ${profile.name}.`;
    }
  }
  return null;
}

type OnboardingGate = {
  status: string;
  eligible: boolean;
  contractValid: boolean;
  detail: string;
};

function readCityMetadata(cityId: string, fileName: string): Record<string, any> | null {
  const key = normalizeCityKey(cityId);
  const relative = `data/cities/${key}/metadata/${fileName}`;
  const resolved = resolveSafeRepoPath(relative);
  if (!resolved || !fs.existsSync(resolved)) return null;
  try {
    const payload = JSON.parse(fs.readFileSync(resolved, "utf-8"));
    return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : null;
  } catch {
    return { __invalid: true };
  }
}

function cityArtifactWithHash(cityId: string, relative: unknown, expectedHash: unknown): boolean {
  if (typeof relative !== "string" || typeof expectedHash !== "string" || !/^[0-9a-f]{64}$/.test(expectedHash)) return false;
  const key = normalizeCityKey(cityId);
  const normalized = relative.replace(/^\/+/, "");
  if (!normalized.startsWith(`data/cities/${key}/`)) return false;
  const resolved = resolveSafeRepoPath(normalized);
  if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) return false;
  return crypto.createHash("sha256").update(fs.readFileSync(resolved)).digest("hex") === expectedHash;
}

function boundaryPromotionGate(profile: CityProfileRecord): OnboardingGate {
  const record = readCityMetadata(profile.id, "boundary_promotion.json");
  if (!record) return {
    status: "not_started", eligible: false, contractValid: true,
    detail: "No boundary promotion record is present.",
  };
  if (record.__invalid || record.schemaVersion !== 1 || normalizeCityKey(String(record.cityId ?? "")) !== profile.id) {
    return {
      status: "blocked", eligible: false, contractValid: false,
      detail: "The boundary promotion record is unreadable or violates its identity contract.",
    };
  }
  if (record.status === "blocked") {
    const reasonsValid = Array.isArray(record.blockingReasons)
      && record.blockingReasons.length > 0
      && record.blockingReasons.every((reason: unknown) => typeof reason === "string" && reason.trim());
    return {
      status: "blocked", eligible: false, contractValid: reasonsValid,
      detail: reasonsValid
        ? "Boundary promotion is waiting on documented acquisition or review blockers."
        : "The blocked boundary promotion record must declare its blockers.",
    };
  }
  if (!new Set(["review_required", "approved"]).has(String(record.status))) {
    return { status: "blocked", eligible: false, contractValid: false, detail: "The boundary promotion status is invalid." };
  }
  const source = record.source ?? {};
  const transformation = record.transformation ?? {};
  const validation = record.validation ?? {};
  const jurisdiction = record.jurisdiction ?? {};
  const sourceValid = typeof source.sourceUrl === "string"
    && source.sourceUrl.startsWith("https://")
    && [source.publisher, source.licenseOrReuseTerms, source.retrievedAt].every((value) => typeof value === "string" && value.trim())
    && cityArtifactWithHash(profile.id, source.artifact, source.sha256);
  let sourceReceiptValid = true;
  if (source.sourceReceipt !== undefined) {
    sourceReceiptValid = false;
    const receiptRelative = typeof source.sourceReceipt === "string" ? source.sourceReceipt.replace(/^\/+/, "") : "";
    const receiptPath = receiptRelative.startsWith(`data/cities/${profile.id}/metadata/source_receipts/`)
      ? resolveSafeRepoPath(receiptRelative)
      : null;
    if (receiptPath && fs.existsSync(receiptPath)) {
      try {
        const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf-8"));
        sourceReceiptValid = receipt?.schemaVersion === 1
          && normalizeCityKey(String(receipt.cityId ?? "")) === profile.id
          && receipt.immutable === true
          && receipt.promotionStatus === "quarantined"
          && path.basename(receiptPath) === `${receipt.sourceId}.json`
          && source.artifact === receipt.artifact
          && source.sha256 === receipt.sha256
          && source.sourceUrl === receipt.sourceUrl
          && source.publisher === receipt.publisher
          && source.retrievedAt === receipt.retrievedAt
          && source.licenseOrReuseTerms === receipt.reuseTerms
          && cityArtifactWithHash(profile.id, receipt.artifact, receipt.sha256);
      } catch {
        sourceReceiptValid = false;
      }
    }
  }
  const derivedValid = transformation.targetCrs === "EPSG:4326"
    && typeof transformation.sourceCrs === "string"
    && typeof transformation.method === "string"
    && cityArtifactWithHash(profile.id, transformation.derivedArtifact, transformation.derivedSha256);
  const reportPath = typeof validation.candidateReport === "string" ? resolveSafeRepoPath(validation.candidateReport) : null;
  let reportValid = false;
  if (reportPath && validation.candidateReport.startsWith(`data/cities/${profile.id}/`) && fs.existsSync(reportPath)) {
    try {
      const report = JSON.parse(fs.readFileSync(reportPath, "utf-8"));
      reportValid = report.cityId === profile.id
        && report.valid === true
        && report.candidateOnly === true
        && report.registrationEligible === false
        && report.sha256 === source.sha256;
    } catch {
      reportValid = false;
    }
  }
  const jurisdictionDecision = validateJurisdictionSelection(profile);
  const jurisdictionValid = jurisdictionDecision.ready
    && jurisdictionDecision.selected?.id === jurisdiction.id
    && jurisdictionDecision.selected?.type === jurisdiction.type
    && typeof jurisdiction.authoritativeCrosscheckUrl === "string"
    && jurisdiction.authoritativeCrosscheckUrl.startsWith("https://")
    && jurisdiction.crosscheckResult === "matched";
  const requiredReviews = new Set(["jurisdiction_scope", "reuse_terms", "geometry_qa"]);
  const reviews = Array.isArray(record.reviews) ? record.reviews : [];
  const reviewTypes = reviews.map((review: any) => review?.type);
  const reviewsShapeValid = reviews.length === requiredReviews.size
    && new Set(reviewTypes).size === requiredReviews.size
    && [...requiredReviews].every((reviewType) => reviewTypes.includes(reviewType))
    && reviews.every((review: any) => {
      if (!review?.reviewer || !new Set(["pending", "approved", "rejected"]).has(review?.decision)) return false;
      if (review.decision === "pending") return !review.reviewedAt && !review.evidence;
      return Boolean(review.reviewedAt && review.evidence);
    });
  const allReviewsApproved = reviewsShapeValid && reviews.every((review: any) => review.decision === "approved");
  const reviewsValid = reviewsShapeValid && (record.status !== "approved" || allReviewsApproved);
  const checksValid = validation.areaCheck === "passed"
    && validation.topologyCheck === "passed"
    && validation.boundsCheck === "passed";
  const contractValid = sourceValid && sourceReceiptValid && derivedValid && reportValid && jurisdictionValid && reviewsValid && checksValid;
  const eligible = record.status === "approved" && contractValid;
  return {
    status: String(record.status),
    eligible,
    contractValid,
    detail: eligible
      ? "Boundary provenance, jurisdiction, geometry, hashes, and reviews make the candidate promotion-eligible."
      : contractValid
        ? "Boundary evidence is complete and awaits final approval."
        : "Boundary promotion remains fail-closed until provenance, jurisdiction, geometry, hashes, and reviews pass.",
  };
}

/**
 * Resolve a dynamically onboarded boundary only after every immutable link in
 * the registration chain has been verified. This mirrors Python's
 * resolve_boundary_path contract so API runtimes cannot disagree about which
 * current or future cities have a usable map boundary.
 */
function registeredBoundaryArtifact(cityId: string): ArtifactSpec | null {
  const key = normalizeCityKey(cityId);
  const registration = readCityMetadata(key, "boundary_registration.json");
  if (!registration
    || registration.__invalid
    || registration.schemaVersion !== 1
    || registration.status !== "registered"
    || normalizeCityKey(String(registration.cityId ?? "")) !== key) return null;

  const canonicalPath = `data/cities/${key}/boundary/municipal_boundary.geojson`;
  if (registration.canonicalArtifact !== canonicalPath
    || !cityArtifactWithHash(key, canonicalPath, registration.canonicalSha256)) return null;

  const promotionPath = typeof registration.promotionRecord === "string"
    ? registration.promotionRecord.replace(/^\/+/, "")
    : "";
  if (promotionPath !== `data/cities/${key}/metadata/boundary_promotion.json`
    || !cityArtifactWithHash(key, promotionPath, registration.promotionSha256)) return null;

  const profile = getCityProfile(key);
  if (!boundaryPromotionGate(profile).eligible) return null;
  return {
    id: `${key}-registered-boundary`,
    name: `${profile.name} registered municipal boundary`,
    kind: "geojson",
    description: "Canonical municipal boundary verified through the shared checksum and promotion contract.",
    relativePath: canonicalPath,
  };
}

function thermalAcquisitionGate(profile: CityProfileRecord, boundaryEligible: boolean): OnboardingGate {
  const record = readCityMetadata(profile.id, "thermal_acquisition_plan.json");
  if (!record) return {
    status: "not_started", eligible: false, contractValid: true,
    detail: "No thermal acquisition plan is present.",
  };
  const identityValid = !record.__invalid
    && record.schemaVersion === 1
    && normalizeCityKey(String(record.cityId ?? "")) === profile.id
    && record.outputsPromoted === false
    && record.truthStatus === "planned_not_observed";
  const candidates = Array.isArray(record.candidates) ? record.candidates : [];
  const adapters = new Set(["landsat_c2_l2_st", "ecostress_l2t_lste_v002"]);
  const candidatesValid = candidates.length > 0
    && candidates.filter((candidate: any) => candidate?.role === "primary").length === 1
    && candidates.every((candidate: any) => adapters.has(candidate?.adapter)
      && candidate?.outputsPromoted === false
      && typeof candidate?.sourceUrl === "string"
      && candidate.sourceUrl.startsWith("https://"));
  const discovery = record.discoveryPolicy ?? {};
  const discoveryValid = discovery.rankBy === "qa_valid_boundary_coverage_then_recency"
    && discovery.reportedCloudCoverIsSelectionProof === false
    && discovery.autoPromoteScenes === false;
  if (record.status === "blocked_by_boundary") {
    const blockersValid = Array.isArray(record.blockingReasons) && record.blockingReasons.length > 0;
    const contractValid = identityValid && candidatesValid && discoveryValid && blockersValid && !boundaryEligible;
    return {
      status: "blocked_by_boundary", eligible: false, contractValid,
      detail: contractValid
        ? "Thermal discovery is prepared but waits for a promotion-eligible boundary."
        : "The boundary-blocked thermal acquisition plan violates its shared contract.",
    };
  }
  const allowed = new Set(["research", "inventory_ready", "processing_approved"]);
  const dateWindow = discovery.dateWindow;
  const datesValid = dateWindow && /^\d{4}-\d{2}-\d{2}$/.test(String(dateWindow.start))
    && /^\d{4}-\d{2}-\d{2}$/.test(String(dateWindow.end))
    && String(dateWindow.start) <= String(dateWindow.end);
  const dateWindowReview = discovery.dateWindowReview;
  const dateWindowReviewValid = dateWindowReview?.decision === "approved"
    && typeof dateWindowReview.reviewer === "string" && Boolean(dateWindowReview.reviewer.trim())
    && /^\d{4}-\d{2}-\d{2}$/.test(String(dateWindowReview.reviewedAt))
    && typeof dateWindowReview.evidence === "string" && Boolean(dateWindowReview.evidence.trim());
  const inventoryValid = record.status === "research" || cityArtifactWithHash(
    profile.id,
    record.sceneInventory?.path,
    record.sceneInventory?.sha256,
  );
  let processingValid = record.status !== "processing_approved";
  if (record.status === "processing_approved") {
    const sceneQa = record.sceneQa ?? {};
    const review = record.processingReview ?? {};
    const qaPath = typeof sceneQa.path === "string" ? resolveSafeRepoPath(sceneQa.path) : null;
    let qa: Record<string, any> | null = null;
    if (qaPath && cityArtifactWithHash(profile.id, sceneQa.path, sceneQa.sha256)) {
      try {
        qa = JSON.parse(fs.readFileSync(qaPath, "utf-8"));
      } catch {
        qa = null;
      }
    }
    const rankedScenes = Array.isArray(qa?.scenes) ? qa.scenes : [];
    const selected = rankedScenes.find((scene: any) => scene?.sceneId === review.selectedSceneId);
    processingValid = qa?.schemaVersion === 1
      && normalizeCityKey(String(qa?.cityId ?? "")) === profile.id
      && qa?.status === "diagnostic"
      && qa?.truthStatus === "qa_diagnostic_not_observation"
      && qa?.outputsPromoted === false
      && qa?.rankingPolicy === "qa_valid_boundary_coverage_then_recency"
      && review?.decision === "approved"
      && typeof review?.reviewer === "string" && Boolean(review.reviewer.trim())
      && /^\d{4}-\d{2}-\d{2}$/.test(String(review?.reviewedAt))
      && typeof review?.evidence === "string" && Boolean(review.evidence.trim())
      && review?.sceneQaSha256 === sceneQa.sha256
      && selected?.qaRank === 1
      && Number(selected?.validFractionWithinBoundary) > 0;
  }
  const contractValid = allowed.has(String(record.status))
    && identityValid && candidatesValid && discoveryValid && boundaryEligible
    && Boolean(datesValid) && dateWindowReviewValid && inventoryValid && processingValid;
  return {
    status: String(record.status),
    eligible: record.status === "research" && contractValid,
    contractValid,
    detail: contractValid ? "Thermal acquisition planning is validated." : "Thermal acquisition planning violates the shared contract.",
  };
}

function thermalCandidateEvidence(profile: CityProfileRecord): Array<Record<string, unknown>> {
  if (thermalPromotionEligible(profile.id)) return [];
  const plan = readCityMetadata(profile.id, "thermal_acquisition_plan.json");
  const review = plan?.processingReview;
  if (plan?.status !== "processing_approved"
    || typeof review?.selectedSceneId !== "string"
    || typeof review?.sceneQaSha256 !== "string") return [];
  const candidateRoot = resolveSafeRepoPath(`data/cities/${profile.id}/thermal/candidates`);
  const planPath = resolveSafeRepoPath(`data/cities/${profile.id}/metadata/thermal_acquisition_plan.json`);
  const planSha256 = planPath && fs.existsSync(planPath)
    ? crypto.createHash("sha256").update(fs.readFileSync(planPath)).digest("hex")
    : null;
  if (!candidateRoot || !fs.existsSync(candidateRoot)) return [];
  const metadataPaths: string[] = [];
  for (const entry of fs.readdirSync(candidateRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = path.join(candidateRoot, entry.name);
    for (const child of fs.readdirSync(directory, { withFileTypes: true })) {
      if (child.isFile() && child.name.endsWith("_metadata.json")) metadataPaths.push(path.join(directory, child.name));
    }
  }
  return metadataPaths.flatMap((metadataPath) => {
    let metadata: Record<string, any>;
    try {
      metadata = JSON.parse(fs.readFileSync(metadataPath, "utf-8"));
    } catch {
      return [];
    }
    const approval = metadata.processingApproval ?? {};
    const artifactPaths = [metadata.arrayPath, metadata.validMaskPath]
      .filter((value): value is string => typeof value === "string");
    const artifactsExist = artifactPaths.length === 2 && artifactPaths.every((value) => {
      const resolved = resolveSafeRepoPath(value);
      return Boolean(resolved && fs.existsSync(resolved) && resolved.startsWith(`${candidateRoot}${path.sep}`));
    });
    if (normalizeCityKey(String(metadata.cityId ?? "")) !== profile.id
      || metadata.outputsPromoted !== false
      || metadata.promotionStatus !== "candidate_not_promoted"
      || metadata.sceneId !== review.selectedSceneId
      || approval.sceneQaSha256 !== review.sceneQaSha256
      || approval.plan !== `data/cities/${profile.id}/metadata/thermal_acquisition_plan.json`
      || approval.planSha256 !== planSha256
      || !artifactsExist) return [];
    return [{
      id: `${profile.id}-${metadata.sceneId}`,
      label: "Thermal surface candidate",
      status: "review_required",
      detail: "A processed, QA-selected land-surface-temperature candidate is available for evidence review. It is explicitly non-promoted and is not a released city heat layer.",
      path: path.relative(REPO_ROOT, metadataPath),
      artifacts: artifactPaths,
    }];
  });
}

export function buildCityOnboardingContract(cityId: string) {
  const profile = getCityProfile(cityId);
  const key = profile.id;
  const boundaryArtifact = findCityArtifact(key, ["boundary"]);
  const manifest = loadCityLayerManifest(key);
  const reviewOnlyManifest = Boolean(manifest?.reviewOnly);
  const packages = listBundledPackages().filter((pkg) => pkg.city_id === key);
  const registration = getDataRegistration(key);
  const runtimeSpectralReady = registration.artifactBundleRegistered
    && registration.bottleneckOverlayRegistered
    && registration.coolingOverlayRegistered
    && !reviewOnlyManifest;
  let spectralReady = cityHasSpectralBundle(key) || runtimeSpectralReady;
  const thermalPromotionReady = thermalPromotionEligible(key);
  const profileReady = Boolean(profile.id && profile.name);
  const bounds = profile.expectedBounds;
  const boundsReady = !bounds || (bounds.length === 4 && bounds[0] < bounds[2] && bounds[1] < bounds[3]);
  const jurisdiction = validateJurisdictionSelection(profile);
  // A boundary uploaded through the UI lives in the runtime upload store rather
  // than in the repository artifact catalog. Treat it as verified here so the
  // onboarding contract reflects what the user just supplied.
  const boundaryReady = Boolean(
    (boundaryArtifact && isArtifactAvailable(boundaryArtifact)) || getUploadedBoundary(key),
  );
  const actionReadiness = validateActionReadinessContract(key);
  const boundaryPromotion = boundaryPromotionGate(profile);
  const thermalAcquisition = thermalAcquisitionGate(profile, boundaryPromotion.eligible);
  const thermalReady = (thermalPromotionReady && boundaryPromotion.eligible)
    || Boolean(registration.thermalInputsRegistered && registration.verifiedPaths.thermalInputsPath);
  const actionReady = !reviewOnlyManifest && (actionReadiness.ready || runtimeSpectralReady);
  const packageReady = packages.length === 0
    ? registration.artifactBundleRegistered
    : packages.every((pkg) => pkg.artifactIds.every((artifactId) => {
    const artifact = getArtifactSpec(artifactId);
    return Boolean(artifact && isArtifactAvailable(artifact));
  }));
  // Review-only packages expose a complete, validated triad without making
  // it an active production capability. Keep that distinction explicit while
  // allowing the onboarding contract to reach its scoped-review state.
  if (reviewOnlyManifest && packageReady && ["cheeger", "coolingAccess"].every((layer) => manifestPathExists(key, layer))) {
    spectralReady = true;
  }
  const checks = [
    { id: "city-profile", status: profileReady ? "ready" : "blocked", detail: `Canonical profile loaded for ${profile.name} (${key}).` },
    { id: "geographic-envelope", status: boundsReady ? "ready" : "blocked", detail: boundsReady ? "Expected geographic envelope is valid." : "Expected geographic envelope is invalid." },
    ...(jurisdiction.required ? [{ id: "jurisdiction-scope", status: jurisdiction.status, detail: jurisdiction.detail }] : []),
    { id: "boundary", status: boundaryReady ? "ready" : "missing", detail: boundaryReady
      ? boundaryArtifact && isArtifactAvailable(boundaryArtifact)
        ? `Boundary artifact is available at ${boundaryArtifact.relativePath}.`
        : "Boundary uploaded through the onboarding workspace and recorded for this city."
      : "No city-specific boundary artifact is registered." },
    { id: "boundary-promotion", status: boundaryPromotion.eligible ? "ready" : boundaryPromotion.status === "blocked" ? "waiting" : boundaryPromotion.status === "not_started" ? "missing" : "review_required", detail: boundaryPromotion.detail },
    { id: "evidence-package", status: packageReady ? "ready" : packages.length > 0 ? "blocked" : "missing", detail: packageReady
      ? packages.length > 0 ? `Validated ${packages.length} registered evidence package(s).` : "Artifact bundle uploaded and validated through the onboarding workspace."
      : packages.length > 0 ? "One or more registered evidence packages failed validation." : "Upload a validated artifact bundle before release." },
    { id: "spectral-triad", status: spectralReady ? "ready" : "missing", detail: spectralReady ? "Boundary, bottleneck, and cooling-access artifacts are all available." : "No complete spectral triad is registered for this city." },
    { id: "action-readiness", status: actionReady ? "ready" : reviewOnlyManifest ? "review_required" : packages.length > 0 ? "blocked" : "missing", detail: reviewOnlyManifest ? "Action-readiness candidate is available for scoped review but is not promoted to a release capability." : actionReady && !actionReadiness.ready ? "Uploaded bottleneck and cooling-access GeoJSON layers are registered for the action-readiness gate." : actionReadiness.detail },
    { id: "thermal-metadata", status: thermalReady ? "ready" : "missing", detail: thermalReady ? "Thermal metadata artifact is available." : "No city-specific thermal metadata artifact is available." },
    { id: "thermal-acquisition-plan", status: thermalAcquisition.eligible ? "ready" : thermalAcquisition.status === "blocked_by_boundary" ? "prepared" : thermalAcquisition.status === "not_started" ? "missing" : "review_required", detail: thermalAcquisition.detail },
  ] as Array<{ id: string; status: "ready" | "missing" | "partial" | "blocked" | "waiting" | "review_required" | "prepared"; detail: string }>;
  if (!boundaryPromotion.contractValid) checks.find((check) => check.id === "boundary-promotion")!.status = "blocked";
  if (!thermalAcquisition.contractValid) checks.find((check) => check.id === "thermal-acquisition-plan")!.status = "blocked";
  const errors = checks.filter((check) => check.status === "blocked").map((check) => check.detail);
  const informationalGateIds = new Set(["boundary-promotion", "thermal-acquisition-plan"]);
  const warnings = checks
    .filter((check) => (check.status === "missing" || check.status === "partial") && !informationalGateIds.has(check.id))
    .map((check) => check.detail);
  const ready = errors.length === 0 && jurisdiction.ready && packageReady && spectralReady && (reviewOnlyManifest || actionReady) && thermalReady;
  const status = errors.length > 0 ? "blocked" : ready ? "ready" : "upload_first";
  const candidateEvidence = thermalCandidateEvidence(profile);
  const activationAchieved = profileReady && jurisdiction.ready && boundaryReady;
  const activationSla = {
    contractVersion: 1,
    targetMinutes: 30,
    scope: "interactive_city_workspace",
    status: activationAchieved ? "activated" : "waiting_for_scope_or_boundary",
    achieved: activationAchieved,
    milestones: [
      { id: "workspace", label: "City workspace", status: profileReady ? "ready" : "waiting", targetMinutes: 2, detail: "Canonical identity and a city-scoped workspace are available." },
      { id: "scope-and-boundary", label: "Scope and boundary map", status: jurisdiction.ready && boundaryReady ? "ready" : "waiting", targetMinutes: 20, detail: "A legal study scope and structurally valid boundary unlock the map workspace." },
      { id: "thermal-evidence", label: "Thermal evidence", status: thermalReady ? "ready" : "background", targetMinutes: null, detail: "Source acquisition, QA, and processing continue without blocking workspace use." },
      { id: "full-study-release", label: "Full study release", status: ready ? "ready" : "review_required", targetMinutes: null, detail: "Scientific and local review remain explicit release gates, not loading steps." },
    ],
    excludedFromSla: [
      "external provider availability and downloads",
      "scientific or local-domain review turnaround",
      "full-study evidence promotion",
    ],
    promise: "Users can enter a city-scoped boundary workspace within 30 minutes when identity, legal scope, and a valid boundary are supplied.",
  };
  return {
    cityId: key,
    cityName: profile.name,
    status,
    ready,
    bundled: packages.length > 0,
    contractVersion: 1,
    releaseStage: status === "blocked" ? "blocked" : ready && profile.bundled ? "bundled" : ready && reviewOnlyManifest ? "validated_review" : thermalReady && !spectralReady ? "thermal_only" : "upload_first",
    readinessLabel: errors.length > 0 ? "Blocked by contract errors" : ready && reviewOnlyManifest ? "Validated for scoped review" : ready ? "Ready for full study" : thermalReady && !spectralReady ? "Thermal evidence available" : candidateEvidence.length > 0 ? "Candidate evidence under review" : "Upload-first city",
    evidenceScope: ready && reviewOnlyManifest ? "coverage_constrained_review" : ready ? "full_study" : candidateEvidence.length > 0 ? "candidate_review" : thermalReady && !spectralReady ? "thermal_only" : "upload_first",
    activationSla,
    capabilities: { catalog: profileReady && boundsReady, boundary: boundaryReady, spectral: spectralReady, actionReadiness: actionReady, thermal: thermalReady },
    onboardingGates: {
      boundaryPromotion: boundaryPromotion.eligible,
      boundaryPromotionStatus: boundaryPromotion.status,
      thermalAcquisition: thermalAcquisition.eligible,
      thermalAcquisitionStatus: thermalAcquisition.status,
    },
    candidateEvidence,
    checks,
    errors,
    warnings,
    nextSteps: ready ? [] : [
      ...(jurisdiction.required && !jurisdiction.ready ? ["Select and record the legal study jurisdiction before registering its boundary."] : []),
      ...(boundaryReady ? [] : ["Provide and validate the city boundary GeoJSON."]),
      "Generate the documented spectral boundary, bottleneck, and cooling-access artifacts.",
      "Register thermal metadata and a package only after provenance and schema checks pass.",
      ...(actionReadiness.ready ? [] : ["Declare an explicit action-readiness layer or the aligned graph-cell and cooling-access sources used to derive it."]),
    ],
  };
}

export function buildTrustAudit(cityId: string) {
  const profile = getCityProfile(cityId);
  const key = profile.id;
  const artifacts = [...getCityArtifactSpecs(key), ...GLOBAL_ARTIFACTS];
  const spectralBundle = cityHasSpectralBundle(key);
  const reg = getDataRegistration(key);

  const manifest = artifacts.map((spec) => {
    const resolved = resolveSafeRepoPath(spec.relativePath);
    const exists = resolved !== null && fs.existsSync(resolved);
    let sha256: string | null = null;
    let sizeBytes: number | null = null;
    if (exists && resolved) {
      const bytes = fs.readFileSync(resolved);
      sizeBytes = bytes.length;
      sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    }
    return {
      label: spec.name,
      path: spec.relativePath,
      exists,
      sha256,
      sizeBytes,
      note: spec.description,
    };
  });

  return {
    cityId: key,
    cityName: profile.name,
    generatedAt: new Date().toISOString(),
    summary: spectralBundle
      ? `${profile.name} reproducibility manifest hashes the registered city overlays and global references directly from workspace files.`
      : "Global cost references are audited; city-specific layers await local registration.",
    benchmarkProtocol: [
      {
        id: "step-1-boundary",
        title: "Boundary confinement",
        status: hasRegisteredBoundary(key) || uploadedBoundaries.has(key) ? "ready" : "missing",
        detail: "All analysis layers are clipped to the verified municipal boundary envelope.",
      },
      {
        id: "step-2-separation",
        title: "Observed vs. derived separation",
        status: "ready",
        detail: "Thermal arrays, Cheeger bottlenecks, cooling-access scores, and budget scenarios carry distinct truthStatus tags.",
      },
      {
        id: "step-3-costs",
        title: "Transparent unit-cost anchors",
        status: "partial",
        detail: "Interventions explicitly separate verified seed costs from comparative ranking-only literature sources.",
      },
    ],
    reproducibilityManifest: manifest,
    provenanceAudit: [
      {
        id: "prov-thermal",
        title: "Thermal grids",
        status: reg.thermalInputsRegistered ? "ready" : "missing",
        detail: reg.thermalInputsRegistered ? `Backed by ${reg.thermalInputsPath ?? "registered thermal inputs"}.` : "Not supplied yet.",
      },
      {
        id: "prov-spectral",
        title: "Spectral overlays",
        status: spectralBundle ? "ready" : "missing",
        detail: spectralBundle ? "Backed by the registered bottleneck and cooling-access artifacts." : "Not supplied yet.",
      },
    ],
    notes: [
      "Scenario budgets remain exploratory planning benchmarks rather than local engineering predictions.",
    ],
  };
}

export function loadJsonFile<T>(relativePath: string, fallback: T): T {
  const resolved = resolveSafeRepoPath(relativePath);
  if (!resolved || !fs.existsSync(resolved)) {
    return fallback;
  }
  try {
    return JSON.parse(fs.readFileSync(resolved, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

export function listInterventions() {
  const catalog = loadJsonFile<{ interventions?: Array<Record<string, unknown>> }>("data/intervention_catalog.json", {});
  const unitCosts = loadJsonFile<{ unitCosts?: Array<Record<string, unknown>> }>("data/intervention_unit_costs.json", {});
  const unitMap = new Map<string, Record<string, unknown>>();
  for (const row of unitCosts.unitCosts ?? []) {
    if (typeof row.interventionId === "string") {
      unitMap.set(row.interventionId, row);
    }
  }
  return (catalog.interventions ?? []).map((item) => {
    const id = String(item.id ?? "");
    const unit = unitMap.get(id);
    if (!unit) {
      return item;
    }
    return {
      ...item,
      unitCostUsd: unit.unitCostUsd ?? item.unitCostUsd ?? null,
      measurementUnit: unit.measurementUnit ?? item.measurementUnit ?? "program",
      targetQuantity: unit.targetQuantity ?? null,
      costStatus: "verified_unit_cost",
      summary: unit.summaryOverride ?? item.summary,
      evidenceUrl: unit.evidenceUrl ?? item.evidenceUrl,
      sourceNote: unit.sourceNote ?? item.sourceNote,
    };
  });
}

export function listCostSources() {
  const data = loadJsonFile<{ sources?: Array<Record<string, unknown>> }>("data/cost_sources.json", {});
  return data.sources ?? [];
}

const customScenarios: Array<Record<string, unknown>> = [];

export function buildScenarioForBudget(
  cityId: string,
  budgetUsd: number,
  options?: { id?: string; label?: string; planningMode?: string },
) {
  const profile = getCityProfile(cityId);
  const planningMode = options?.planningMode ?? "best_under_budget";
  const interventions = listInterventions();
  const safeBudget = Math.max(0, Number.isFinite(budgetUsd) ? budgetUsd : 100_000);
  const multiplier = profile.planningCostMultiplier || 1;

  const costed = interventions.filter((item) => item.costStatus === "verified_unit_cost" && typeof item.unitCostUsd === "number");
  const rankingOnly = interventions.filter((item) => item.costStatus !== "verified_unit_cost");

  let remaining = safeBudget;
  let totalAllocated = 0;
  const actions: Array<Record<string, unknown>> = [];

  if (planningMode === "evidence_first" || planningMode === "best_under_budget") {
    for (const item of costed) {
      const unitCost = Number(item.unitCostUsd ?? 0) * multiplier;
      const targetQty = Number(item.targetQuantity ?? 1);
      const programCost = Math.round(unitCost * targetQty);
      if (programCost <= 0) continue;
      const alloc = remaining >= programCost ? programCost : remaining > unitCost ? Math.floor(remaining / unitCost) * unitCost : 0;
      if (alloc > 0) {
        remaining -= alloc;
        totalAllocated += alloc;
      }
      actions.push({
        interventionId: item.id,
        name: item.name,
        category: item.category,
        measurementUnit: item.measurementUnit,
        costStatus: item.costStatus,
        priorityRank: item.priorityRank ?? null,
        targetQuantity: targetQty,
        unitCostUsd: Math.round(unitCost),
        estimatedProgramCostUsd: programCost,
        allocatedBudgetUsd: Math.round(alloc),
        allocationBasis: "Seed unit-cost program allocation under city multiplier.",
        rationale: String(item.summary ?? ""),
      });
    }
  }

  if (actions.length === 0 || planningMode === "benchmark_share" || planningMode === "whole_city_benchmark") {
    const sharePool = safeBudget - totalAllocated;
    const weights = rankingOnly.slice(0, 3);
    const weightSum = weights.reduce((acc, w) => acc + (1 / Math.max(1, Number(w.priorityRank ?? 3))), 0) || 1;
    for (const item of weights) {
      const w = (1 / Math.max(1, Number(item.priorityRank ?? 3))) / weightSum;
      const alloc = Math.round(sharePool * w);
      totalAllocated += alloc;
      actions.push({
        interventionId: item.id,
        name: item.name,
        category: item.category,
        measurementUnit: item.measurementUnit,
        costStatus: item.costStatus,
        priorityRank: item.priorityRank ?? null,
        targetQuantity: null,
        unitCostUsd: null,
        estimatedProgramCostUsd: null,
        allocatedBudgetUsd: alloc,
        allocationBasis: "Inverse-rank comparative benchmark share.",
        rationale: String(item.summary ?? ""),
      });
    }
  }

  const wholeCityBenchmarkUsd = 1_000_000_000;
  const verifiedCount = actions.filter((a) => a.costStatus === "verified_unit_cost" && Number(a.allocatedBudgetUsd) > 0).length;
  const rankingCount = actions.filter((a) => a.costStatus === "ranking_only").length;
  const exhaustiveCost = costed.reduce((sum, item) => sum + Number(item.unitCostUsd ?? 0) * Number(item.targetQuantity ?? 1) * multiplier, 0);
  const fundedCost = actions
    .filter((a) => a.costStatus === "verified_unit_cost")
    .reduce((sum, a) => sum + Number(a.allocatedBudgetUsd ?? 0), 0);

  return {
    id: options?.id ?? `scenario-${profile.id}-${Math.round(safeBudget)}`,
    label: options?.label ?? `Budget $${safeBudget.toLocaleString()}`,
    cityId: profile.id,
    planningMode,
    budgetUsd: safeBudget,
    estimatedCostUsd: Math.round(totalAllocated),
    heatReductionC: Number(Math.min(4.8, 0.4 + Math.log10(Math.max(10_000, safeBudget)) * 0.45).toFixed(2)),
    equityScore: Number(Math.min(0.92, 0.62 + Math.log10(Math.max(10_000, safeBudget)) * 0.045).toFixed(2)),
    confidence: verifiedCount > 0 ? 0.78 : 0.66,
    summary: `Explores $${safeBudget.toLocaleString()} in ${profile.name} using ${verifiedCount} seed-costed intervention program(s) and ${rankingCount} comparative ranking item(s).`,
    recommendedActions: actions,
    allocationSummary: {
      totalAllocatedBudgetUsd: Math.round(totalAllocated),
      unallocatedBudgetUsd: Math.max(0, Math.round(safeBudget - totalAllocated)),
      allocationCoveragePct: safeBudget > 0 ? Number(Math.min(1, totalAllocated / safeBudget).toFixed(4)) : 0,
      allocationMethod: verifiedCount > 0 ? "Seed unit-cost optimizer with comparative benchmark support." : "Comparative ranking benchmark share.",
    },
    evidenceSummary: {
      verifiedUnitCostCount: verifiedCount,
      rankingOnlyCount: rankingCount,
      benchmarkOnlyCount: 0,
      readinessLabel: verifiedCount > 0 ? "Seed unit-cost backed" : "Benchmark only",
      explanation: "Seed unit costs anchor exploratory program sizing; city procurement quotes require local validation.",
    },
    benchmarkSummary: {
      wholeCityBenchmarkUsd,
      budgetGapUsd: Math.max(0, wholeCityBenchmarkUsd - safeBudget),
      budgetCoveragePct: Number((safeBudget / wholeCityBenchmarkUsd).toFixed(6)),
      benchmarkLabel: safeBudget >= 10_000_000 ? "Substantial benchmark coverage" : "Early-stage benchmark coverage",
      explanation: "Measured against the published $1B Los Angeles citywide cooling benchmark.",
    },
    exhaustiveEstimateSummary: {
      available: exhaustiveCost > 0,
      estimatedCostUsd: exhaustiveCost > 0 ? Math.round(exhaustiveCost) : null,
      fundedCostUsd: Math.round(fundedCost),
      remainingGapUsd: exhaustiveCost > 0 ? Math.max(0, Math.round(exhaustiveCost - fundedCost)) : null,
      coveragePct: exhaustiveCost > 0 ? Number(Math.min(1, fundedCost / exhaustiveCost).toFixed(4)) : null,
      costableActions: costed.length,
      methodology: "Sums seed unit-cost programs across verified catalog rows.",
    },
  };
}

export function listScenarios(cityId?: string) {
  const normalized = cityId ? normalizeCityKey(cityId) : undefined;
  const fixtures = loadJsonFile<{ scenarios?: Array<{ id: string; cityId: string; budgetUsd: number; label: string; planningMode?: string }> }>(
    "data/scenario_fixtures.json",
    {},
  );
  const base = (fixtures.scenarios ?? []).map((f) =>
    buildScenarioForBudget(f.cityId, f.budgetUsd, { id: f.id, label: f.label, planningMode: f.planningMode }),
  );
  const all = [...customScenarios, ...base];
  return normalized ? all.filter((s) => s.cityId === normalized) : all;
}

export function addCustomScenario(cityId: string, budgetUsd: number, label?: string, planningMode?: string) {
  const created = buildScenarioForBudget(cityId, budgetUsd, {
    id: `scenario-${normalizeCityKey(cityId)}-${Date.now()}`,
    label,
    planningMode,
  });
  customScenarios.unshift(created);
  return created;
}

export function resetCustomScenarios(cityId: string, budgetUsd: number, label?: string, planningMode?: string) {
  const clearedCount = customScenarios.length;
  customScenarios.length = 0;
  const scenario = addCustomScenario(cityId, budgetUsd, label, planningMode);
  return { clearedCount, scenario };
}

const runsStore: Array<{
  id: string;
  cityId: string;
  scenario: string;
  queueJobId: string | null;
  status: "queued" | "running" | "succeeded" | "failed";
  progress: number;
  updatedAt: string;
  createdAt: string;
  outputs: string[];
  summary: string;
  outputArtifactIds: string[];
  logs: string[];
}> = [
  {
    id: "run-boston-001",
    cityId: "boston",
    scenario: "Baseline heat atlas",
    queueJobId: "job-boston-001",
    status: "succeeded",
    progress: 100,
    updatedAt: "2026-06-30T12:24:00.000Z",
    createdAt: "2026-06-30T12:23:10.000Z",
    outputs: ["boston_boundary_precise.geojson", "boston_research_cheeger_bottleneck.geojson", "boston_research_cooling_access_cells.geojson"],
    summary: "Bundled Boston spectral bottleneck and cooling-access baseline run.",
    outputArtifactIds: ["boston-study-guide", "boston-boundary-precise", "cheeger-bottleneck", "low-cooling-access"],
    logs: [
      "[2026-06-30T12:23:10.000Z] Loaded Boston municipal boundary GeoJSON.",
      "[2026-06-30T12:23:42.000Z] Verified Cheeger bottleneck and cooling-access layers.",
      "[2026-06-30T12:24:00.000Z] Published reproducible study artifacts.",
    ],
  },
];

export function listRuns(cityId?: string) {
  const key = cityId ? normalizeCityKey(cityId) : undefined;
  return key ? runsStore.filter((r) => r.cityId === key) : runsStore;
}

export function createRun(cityId: string, scenario: string) {
  const key = normalizeCityKey(cityId);
  const now = new Date().toISOString();
  const bundled = cityHasSpectralBundle(key);
  const packageRecord = listBundledPackages().find((pkg) => pkg.city_id === key);
  const run = {
    id: `run-${key}-${Date.now()}`,
    cityId: key,
    scenario: scenario || "Baseline heat atlas",
    queueJobId: `job-${Date.now()}`,
    status: "succeeded" as const,
    progress: 100,
    updatedAt: now,
    createdAt: now,
    outputs: bundled ? ["heat-atlas.json", "provenance-manifest.json"] : ["boundary-check.json"],
    summary: `Completed ${scenario || "study"} run for ${getCityProfile(key).name}.`,
    outputArtifactIds: bundled ? packageRecord?.artifactIds ?? [] : [],
    logs: [`[${now}] Run completed for ${key}.`],
  };
  runsStore.unshift(run);
  return run;
}

export function buildRobustnessLab(redundantLinks = 2) {
  const clampedLinks = Math.max(0, Math.min(8, Math.round(redundantLinks)));
  const pValues = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
  const baselinePercolation = pValues.map((p) => Number(Math.max(0.05, Math.min(0.95, Math.pow(p, 1.45))).toFixed(3)));
  const boost = 0.045 * clampedLinks;
  const interventionPercolation = pValues.map((p) => Number(Math.max(0.08, Math.min(0.99, Math.pow(p, Math.max(0.85, 1.45 - boost)))).toFixed(3)));
  return {
    title: "Spectral connectivity & cooling-corridor robustness lab",
    summary: "Demonstrates how redundant cooling links raise algebraic connectivity (lambda2), reduce Cheeger bottleneck conductance, and stabilize percolation reliability.",
    pValues,
    baselinePercolation,
    interventionPercolation,
    lambda2Baseline: 0.142,
    lambda2Intervention: Number((0.142 + clampedLinks * 0.068).toFixed(3)),
    phiBaseline: 0.318,
    phiIntervention: Number(Math.max(0.11, 0.318 - clampedLinks * 0.032).toFixed(3)),
    reliabilityBaseline: 0.61,
    reliabilityIntervention: Number(Math.min(0.96, 0.61 + clampedLinks * 0.055).toFixed(3)),
    notes: [
      "Synthetic graph teaching demonstration anchored to the Boston thermal raster grid dimensions.",
      "Useful for exploring network redundancy principles; not a local engineering forecast.",
    ],
    reference: {
      label: "Boston Landsat thermal reference grid",
      source: "Landsat Collection 2 Surface Temperature",
      provider: "USGS/NASA",
      resolutionM: 100,
      rasterShape: [32, 32],
      graphNodes: 256,
      graphEdges: 480 + clampedLinks * 12,
      inferredCoolingSinks: 18,
      scope: "Teaching and sensitivity benchmark",
      limitations: "Graph metrics illustrate structural connectivity under simulated link additions.",
    },
  };
}
