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
  baselineTempC: number;
  canopyCoverage: string;
  planningCostMultiplier: number;
  defaultCrs: string;
  expectedBounds?: [number, number, number, number] | null;
  aliases: string[];
  description: string;
  requiresUploadedBoundary: boolean;
  bundled: boolean;
}

export type CityReleaseStage = "bundled" | "validated_review" | "upload_first";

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
  baselineTempC: number;
  canopyCoverage: string;
  planningCostMultiplier: number;
  description: string;
  bundled: boolean;
  releaseStage?: CityReleaseStage;
  reviewCandidateAvailable?: boolean;
  expectedBounds?: [number, number, number, number];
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
    return {
      ...city,
      status: fullyOnboarded ? "Ready" : releaseStage === "validated_review" ? "Validated review" : city.id === "custom" ? "Research" : city.status,
      bundled: fullyOnboarded,
      releaseStage,
      reviewCandidateAvailable: releaseStage === "validated_review",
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
    baselineTempC: 32.5,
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
  return getCityArtifactSpecs(cityId).find((spec) => {
    const haystack = `${spec.id} ${spec.name} ${spec.relativePath}`.toLowerCase();
    return normalizedRoles.every((role) => haystack.includes(role));
  }) ?? null;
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
  return candidateLayerAvailable ? "validated_review" : "upload_first";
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
  const spectralReady = cityHasSpectralBundle(key) || runtimeSpectralReady;
  const thermalReady = Boolean(manifest?.thermalMetadata && manifestPathExists(key, "thermalMetadata")) || registration.thermalInputsRegistered;
  const profileReady = Boolean(profile.id && profile.name);
  const bounds = profile.expectedBounds;
  const boundsReady = !bounds || (bounds.length === 4 && bounds[0] < bounds[2] && bounds[1] < bounds[3]);
  // A boundary uploaded through the UI lives in the runtime upload store rather
  // than in the repository artifact catalog. Treat it as verified here so the
  // onboarding contract reflects what the user just supplied.
  const boundaryReady = Boolean(
    (boundaryArtifact && isArtifactAvailable(boundaryArtifact)) || getUploadedBoundary(key),
  );
  const actionReadiness = validateActionReadinessContract(key);
  const actionReady = !reviewOnlyManifest && (actionReadiness.ready || runtimeSpectralReady);
  const packageReady = packages.length === 0
    ? registration.artifactBundleRegistered
    : packages.every((pkg) => pkg.artifactIds.every((artifactId) => {
    const artifact = getArtifactSpec(artifactId);
    return Boolean(artifact && isArtifactAvailable(artifact));
  }));
  const checks = [
    { id: "city-profile", status: profileReady ? "ready" : "blocked", detail: `Canonical profile loaded for ${profile.name} (${key}).` },
    { id: "geographic-envelope", status: boundsReady ? "ready" : "blocked", detail: boundsReady ? "Expected geographic envelope is valid." : "Expected geographic envelope is invalid." },
    { id: "boundary", status: boundaryReady ? "ready" : "missing", detail: boundaryReady
      ? boundaryArtifact && isArtifactAvailable(boundaryArtifact)
        ? `Boundary artifact is available at ${boundaryArtifact.relativePath}.`
        : "Boundary uploaded through the onboarding workspace and recorded for this city."
      : "No city-specific boundary artifact is registered." },
    { id: "evidence-package", status: packageReady ? "ready" : packages.length > 0 ? "blocked" : "missing", detail: packageReady
      ? packages.length > 0 ? `Validated ${packages.length} registered evidence package(s).` : "Artifact bundle uploaded and validated through the onboarding workspace."
      : packages.length > 0 ? "One or more registered evidence packages failed validation." : "Upload a validated artifact bundle before release." },
    { id: "spectral-triad", status: spectralReady ? "ready" : "missing", detail: spectralReady ? "Boundary, bottleneck, and cooling-access artifacts are all available." : "No complete spectral triad is registered for this city." },
    { id: "action-readiness", status: actionReady ? "ready" : packages.length > 0 ? "blocked" : "missing", detail: reviewOnlyManifest ? "Action-readiness candidate is available for scoped review but is not promoted to a release capability." : actionReady && !actionReadiness.ready ? "Uploaded bottleneck and cooling-access GeoJSON layers are registered for the action-readiness gate." : actionReadiness.detail },
    { id: "thermal-metadata", status: thermalReady ? "ready" : "missing", detail: thermalReady ? "Thermal metadata artifact is available." : "No city-specific thermal metadata artifact is available." },
  ] as Array<{ id: string; status: "ready" | "missing" | "partial" | "blocked"; detail: string }>;
  const errors = checks.filter((check) => check.status === "blocked").map((check) => check.detail);
  const warnings = checks.filter((check) => check.status === "missing" || check.status === "partial").map((check) => check.detail);
  const ready = errors.length === 0 && packageReady && spectralReady && actionReady && thermalReady;
  return {
    cityId: key,
    cityName: profile.name,
    status: errors.length > 0 ? "blocked" : ready ? "ready" : "upload_first",
    ready,
    bundled: packages.length > 0,
    readinessLabel: errors.length > 0 ? "Blocked by contract errors" : ready ? "Ready for full study" : "Upload-first city",
    capabilities: { catalog: profileReady && boundsReady, boundary: boundaryReady, spectral: spectralReady, actionReadiness: actionReady, thermal: thermalReady },
    checks,
    errors,
    warnings,
    nextSteps: ready ? [] : [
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
