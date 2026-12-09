import express from "express";
import { execFileSync } from "node:child_process";
import { timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CITY_ARTIFACTS,
  GLOBAL_ARTIFACTS,
  REPO_ROOT,
  addCustomScenario,
  buildCityExperience,
  buildCityOnboardingContract,
  buildCityReadiness,
  buildRobustnessLab,
  buildScenarioForBudget,
  buildTrustAudit,
  cityHasSpectralBundle,
  createRun,
  getArtifactSpec,
  getCityProfile,
  getDataRegistration,
  getUploadedBoundary,
  findCityArtifact,
  isArtifactAvailable,
  listBundledPackages,
  listCities,
  listCostSources,
  listInterventions,
  listRuns,
  listScenarios,
  normalizeCityKey,
  resetCustomScenarios,
  resolveSafeRepoPath,
  saveUploadedBoundary,
  saveCityDataUpload,
  setDataRegistration,
  upsertCity,
  validateBoundaryGeojson,
  validateJurisdictionSelection,
} from "./server/cityData.ts";
import {
  buildMitigationLabBaseline,
  buildCityLiveThermal,
  buildCityMap,
  buildCitySpectral,
  buildMitigationLabGraphBaseline,
  buildMitigationLabGraphDelta,
  setLiveThermalEnabled,
} from "./server/cityMaps.ts";
import { buildHeatSinkAnalysis } from "./server/heatSinkAnalysis.ts";

const PORT = Number(process.env.PORT ?? 3000);
const HOST = "0.0.0.0";
const WEB_ROOT = path.resolve(REPO_ROOT, "web");
const WEB_DIST = path.join(WEB_ROOT, "dist");

function nodeAuthRequired() {
  const configured = process.env.UHD_ENFORCE_AUTH?.trim().toLowerCase();
  if (["0", "false", "no", "off"].includes(configured ?? "")) return false;
  return ["production", "serverless"].includes(process.env.NODE_ENV?.trim().toLowerCase() ?? "")
    || process.env.VERCEL === "1"
    || ["1", "true", "yes", "on"].includes(configured ?? "");
}

function configuredNodeTokens(): string[] {
  const raw = process.env.UHD_ACCESS_TOKENS?.trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? Object.keys(parsed) : [];
  } catch {
    return raw.split(",").map((token) => token.trim()).filter(Boolean);
  }
}

function hasValidNodeToken(candidate: string | undefined, tokens: string[]) {
  if (!candidate) return false;
  const candidateBytes = Buffer.from(candidate);
  return tokens.some((token) => {
    const tokenBytes = Buffer.from(token);
    return candidateBytes.length === tokenBytes.length && timingSafeEqual(candidateBytes, tokenBytes);
  });
}

function nodeRequestIsAuthorized(candidate: string | undefined) {
  return !nodeAuthRequired() || hasValidNodeToken(candidate, configuredNodeTokens());
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });
  // Authenticate mutations before allocating or parsing request bodies. This
  // mirrors the Python pure-ASGI boundary and keeps malformed or oversized
  // unauthenticated payloads away from every current and future write route.
  app.use("/api", (req, res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !nodeAuthRequired()) {
      next();
      return;
    }
    const tokens = configuredNodeTokens();
    if (!tokens.length) {
      res.status(503).json({ detail: "State-changing API access is disabled until UHD_ACCESS_TOKENS is configured." });
      return;
    }
    if (!hasValidNodeToken(req.header("x-api-key"), tokens)) {
      res.status(401).json({ detail: "Missing or invalid x-api-key" });
      return;
    }
    next();
  });
  app.use(express.json({ limit: "8mb" }));

  // Serve only registered city artifacts from their city-scoped data root.
  // This is the same manifest path used by the map payload, so large GeoJSON
  // overlays can be lazy-loaded without exposing arbitrary repository files.
  app.use("/city-data", (req, res, next) => {
    const parts = req.path.split("/").filter(Boolean);
    const cityId = normalizeCityKey(parts.shift());
    const relativeAsset = parts.join("/");
    const cityRoot = resolveSafeRepoPath(`data/cities/${cityId}`);
    const resolved = resolveSafeRepoPath(`data/cities/${cityId}/${relativeAsset}`);
    if (!cityRoot || !resolved || !relativeAsset || (!resolved.startsWith(cityRoot + path.sep)) || !fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      res.status(404).json({ detail: "City artifact not found" });
      return;
    }
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
    res.sendFile(resolved, (error) => {
      if (error && !res.headersSent) next(error);
    });
  });

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "urban-heat-democratization", runtime: "node" });
  });

  app.get("/api/v1/auth/session", (req, res) => {
    if (!nodeRequestIsAuthorized(req.header("x-api-key"))) {
      res.status(401).json({ detail: "Missing or invalid x-api-key" });
      return;
    }
    res.json({
      userId: "public-workspace-user",
      displayName: "Public Study Workspace",
      authEnforced: nodeAuthRequired(),
      activeWorkspaceId: "city-lab",
      memberships: [{ id: "city-lab", role: "admin" }],
    });
  });

  app.get("/api/v1/workspaces", (req, res) => {
    if (!nodeRequestIsAuthorized(req.header("x-api-key"))) {
      res.status(401).json({ detail: "Missing or invalid x-api-key" });
      return;
    }
    res.json([{ id: "city-lab", role: "admin" }]);
  });

  app.get("/api/v1/cities", (_req, res) => {
    res.json({ cities: listCities() });
  });

  app.get("/api/v1/city-experiences", (_req, res) => {
    const experiences = listCities()
      .filter((c) => c.id !== "custom")
      .map((c) => buildCityExperience(c.id));
    res.json(experiences);
  });

  app.post("/api/v1/cities/onboard", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const rawName = typeof body.name === "string" ? body.name.trim() : "";
    if (!rawName) {
      res.status(422).json({ detail: "City name is required." });
      return;
    }
    const cityKey = normalizeCityKey(typeof body.cityId === "string" ? body.cityId : rawName);
    const region = typeof body.region === "string" && body.region.trim() ? body.region.trim() : "Custom";
    const population = typeof body.population === "string" && body.population.trim() ? body.population.trim() : "User supplied";
    const boundarySource = typeof body.boundarySource === "string" ? body.boundarySource : "upload";
    const notes = typeof body.notes === "string" ? body.notes.trim() : "";
    const existing = getCityProfile(cityKey);
    if (boundarySource !== "upload" && boundarySource !== "catalog") {
      res.status(400).json({ detail: "Boundary source must be an uploaded GeoJSON or a registered catalog boundary." });
      return;
    }
    const jurisdictionId = typeof body.jurisdictionId === "string" ? body.jurisdictionId : null;
    const jurisdictionType = typeof body.jurisdictionType === "string" ? body.jurisdictionType : null;
    const jurisdiction = validateJurisdictionSelection(existing, jurisdictionId, jurisdictionType);
    if (jurisdiction.required && !jurisdiction.ready) {
      res.status(400).json({ detail: jurisdiction.detail });
      return;
    }

    const registeredBoundary = findCityArtifact(cityKey, ["boundary"]);
    let boundaryAvailable = isArtifactAvailable(registeredBoundary);
    if (boundarySource === "upload" && typeof body.boundary_geojson_text === "string" && body.boundary_geojson_text.trim()) {
      try {
        const parsed = JSON.parse(body.boundary_geojson_text) as Record<string, unknown>;
        const validationError = parsed && typeof parsed === "object" ? validateBoundaryGeojson(existing, parsed) : "Uploaded boundary must be a GeoJSON object.";
        if (validationError) {
          res.status(422).json({ detail: validationError });
          return;
        }
        saveUploadedBoundary(cityKey, parsed);
        boundaryAvailable = true;
      } catch {
        res.status(422).json({ detail: "Uploaded boundary is not valid JSON." });
        return;
      }
    }
    if (boundarySource === "upload" && !boundaryAvailable) {
      res.status(400).json({ detail: "Upload a valid GeoJSON boundary before saving this city." });
      return;
    }
    if (boundarySource === "catalog" && !boundaryAvailable) {
      res.status(400).json({ detail: "This city has no registered catalog boundary; upload a validated GeoJSON boundary instead." });
      return;
    }

    const updated = {
      ...existing,
      id: cityKey,
      name: rawName,
      region,
      population,
      status: (existing.bundled ? "Ready" : boundaryAvailable ? "Research" : "Needs boundary") as "Ready" | "Needs boundary" | "Research",
      description: notes || existing.description,
      baselineTempC: existing.baselineTempC,
      jurisdictionId,
      jurisdictionType,
    };
    upsertCity(updated);

    res.status(201).json({
      city: updated,
      boundary_path: registeredBoundary?.relativePath ?? null,
      boundary_available: boundaryAvailable,
    });
  });

  app.get("/api/v1/cities/:cityId", (req, res) => {
    res.json(getCityProfile(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/experience", (req, res) => {
    res.json(buildCityExperience(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/map", (req, res) => {
    try {
      res.json(buildCityMap(req.params.cityId));
    } catch (error) {
      console.error("Failed to build city map:", error);
      res.status(500).json({ detail: "Error retrieving city map" });
    }
  });

  app.get("/api/v1/cities/:cityId/live-thermal", (req, res) => {
    res.json(buildCityLiveThermal(req.params.cityId));
  });

  app.post("/api/v1/cities/:cityId/live-thermal/enable", (req, res) => {
    res.json(setLiveThermalEnabled(req.params.cityId, true));
  });

  app.post("/api/v1/cities/:cityId/live-thermal/disable", (req, res) => {
    res.json(setLiveThermalEnabled(req.params.cityId, false));
  });

  app.post("/api/v1/cities/:cityId/live-thermal/refresh", (req, res) => {
    res.json(buildCityLiveThermal(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/readiness", (req, res) => {
    res.json(buildCityReadiness(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/onboarding-contract", (req, res) => {
    res.json(buildCityOnboardingContract(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/planner-validation", (req, res) => {
    const readiness = buildCityReadiness(req.params.cityId);
    res.json({
      cityId: readiness.cityId,
      cityName: readiness.cityName,
      valid: readiness.bundled,
      errors: readiness.bundled ? [] : ["City still needs local thermal and spectral layer validation."],
      warnings: ["Scenario outputs remain benchmark explorations rather than engineering predictions."],
      checks: readiness.checks,
    });
  });

  app.get("/api/v1/cities/:cityId/benchmarks", (req, res) => {
    const profile = getCityProfile(req.params.cityId);
    const cases = [50_000, 250_000, 1_000_000].map((budget) => {
      const s = buildScenarioForBudget(profile.id, budget);
      return {
        id: s.id,
        label: s.label,
        budgetUsd: s.budgetUsd,
        planningMode: s.planningMode,
        actionCount: s.recommendedActions.length,
        confidence: s.confidence,
        allocationCoveragePct: s.allocationSummary.allocationCoveragePct,
        benchmarkLabel: s.benchmarkSummary.benchmarkLabel,
        exhaustiveAvailable: s.exhaustiveEstimateSummary.available,
        summary: s.summary,
        sourceNote: "Seed unit costs + NYSERDA comparative ranking.",
      };
    });
    res.json({
      cityId: profile.id,
      cityName: profile.name,
      generatedAt: new Date().toISOString(),
      headline: `Benchmark scenario suite for ${profile.name}`,
      cases,
      notes: ["Benchmarks illustrate budget allocation scaling across starter thresholds."],
    });
  });

  app.get("/api/v1/cities/:cityId/trust-audit", (req, res) => {
    res.json(buildTrustAudit(req.params.cityId));
  });

  app.get("/api/v1/cities/:cityId/data-registration", (req, res) => {
    res.json(getDataRegistration(req.params.cityId));
  });

  app.post("/api/v1/cities/:cityId/data-registration", (req, res) => {
    res.json(setDataRegistration(req.params.cityId, (req.body ?? {}) as Record<string, unknown>));
  });

  app.post("/api/v1/cities/:cityId/data-registration/upload", (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const role = body.role;
    const fileName = typeof body.fileName === "string" ? body.fileName : "";
    const content = typeof body.content === "string" ? body.content : "";
    if (!["thermalInputs", "artifactBundle", "bottleneckOverlay", "coolingOverlay"].includes(String(role))) {
      res.status(422).json({ detail: "Unknown city data upload role." });
      return;
    }
    try {
      res.status(201).json(saveCityDataUpload(req.params.cityId, role as "thermalInputs" | "artifactBundle" | "bottleneckOverlay" | "coolingOverlay", fileName, content));
    } catch (error) {
      res.status(422).json({ detail: error instanceof Error ? error.message : "Uploaded city data could not be validated." });
    }
  });

  app.put("/api/v1/cities/:cityId/data-registration", (req, res) => {
    res.json(setDataRegistration(req.params.cityId, (req.body ?? {}) as Record<string, unknown>));
  });

  app.get("/api/v1/cities/:cityId/spectral", (req, res) => {
    res.json(buildCitySpectral(req.params.cityId));
  });

  app.get("/api/v1/address-advice/cities/:cityId", (req, res) => {
    const profile = getCityProfile(req.params.cityId);
    const registration = getDataRegistration(profile.id);
    const spectralReady = cityHasSpectralBundle(profile.id);
    const boundaryReady = Boolean(getUploadedBoundary(profile.id)) || registration.verifiedPaths.bottleneckOverlayPath || registration.verifiedPaths.coolingOverlayPath || registration.verifiedPaths.artifactBundlePath;
    const thermalSpec = findCityArtifact(profile.id, ["thermal", "metadata"]);
    const bottleneckSpec = findCityArtifact(profile.id, ["bottleneck", "cheeger"]);
    const coolingSpec = findCityArtifact(profile.id, ["cooling", "access"]);
    const layers = [
      thermalSpec && isArtifactAvailable(thermalSpec) ? {
        label: "Registered thermal study surfaces",
        status: "available",
        detail: "Registered land-surface temperature study grids; not live telemetry.",
        sourceName: thermalSpec.name,
        provider: "Registered city package",
        resolutionM: null,
        artifactUrl: `/api/v1/artifacts/${encodeURIComponent(thermalSpec.id)}`,
      } : null,
      bottleneckSpec && isArtifactAvailable(bottleneckSpec) ? {
        label: "Cheeger bottleneck overlay",
        status: "available",
        detail: "Derived spectral bottleneck cells from the registered city graph.",
        sourceName: bottleneckSpec.name,
        provider: "Registered city package",
        resolutionM: null,
        artifactUrl: `/api/v1/artifacts/${encodeURIComponent(bottleneckSpec.id)}`,
      } : null,
      coolingSpec && isArtifactAvailable(coolingSpec) ? {
        label: "Cooling-access overlay",
        status: "available",
        detail: "Derived cooling-access cells from the registered city graph.",
        sourceName: coolingSpec.name,
        provider: "Registered city package",
        resolutionM: null,
        artifactUrl: `/api/v1/artifacts/${encodeURIComponent(coolingSpec.id)}`,
      } : null,
    ].filter((layer): layer is NonNullable<typeof layer> => Boolean(layer));
    res.json({
      cityId: profile.id,
      cityName: profile.name,
      status: spectralReady || boundaryReady ? "available" : "limited",
      coverage: boundaryReady ? `${profile.name} registered boundary and study context` : "Boundary pending",
      analysisScale: spectralReady ? "Registered city study grid cells" : "Parcel / block guidance",
      spectralStatus: spectralReady ? "available" : "not_available",
      spectralDetail: spectralReady ? `${profile.name} has registered spectral overlays for contextual inspection.` : "Spectral overlays are not yet bundled for this city.",
      layers,
      limits: [
        "Grid cells indicate neighborhood-scale study context, not indoor or parcel-level heat safety measurements.",
      ],
      generatedAt: new Date().toISOString(),
    });
  });

  app.get("/api/v1/bundled-packages", (_req, res) => {
    res.json(listBundledPackages());
  });

  app.get("/api/v1/bundled-packages/:packageId", (req, res) => {
    const found = listBundledPackages().find((p) => p.id === req.params.packageId);
    if (!found) {
      res.status(404).json({ detail: "Package not found" });
      return;
    }
    res.json(found);
  });

  app.get("/api/v1/bundled-packages/:packageId/validate", (req, res) => {
    const found = listBundledPackages().find((p) => p.id === req.params.packageId);
    if (!found) {
      res.status(404).json({ detail: "Package not found" });
      return;
    }
    const checks = found.artifactIds.map((id) => {
      const spec = getArtifactSpec(id);
      const resolved = spec ? resolveSafeRepoPath(spec.relativePath) : null;
      const exists = resolved !== null && fs.existsSync(resolved);
      return {
        id,
        label: spec?.name ?? id,
        status: exists ? "ready" : "missing",
        detail: exists && spec ? `Verified at ${spec.relativePath}` : "Artifact file missing",
      };
    });
    res.json({
      packageId: found.id,
      cityId: found.city_id,
      valid: checks.every((c) => c.status === "ready"),
      errors: [],
      warnings: [],
      checks,
    });
  });

  app.get("/api/v1/artifacts", (_req, res) => {
    const specs = [...Object.values(CITY_ARTIFACTS).flat(), ...GLOBAL_ARTIFACTS];
    const records = specs.map((spec) => {
      const resolved = resolveSafeRepoPath(spec.relativePath);
      let preview = spec.description;
      if (resolved && fs.existsSync(resolved)) {
        try {
          preview = fs.readFileSync(resolved, "utf-8").slice(0, 280);
        } catch {
          preview = spec.description;
        }
      }
      return {
        id: spec.id,
        name: spec.name,
        kind: spec.kind,
        description: spec.description,
        downloadUrl: `/api/v1/artifacts/${encodeURIComponent(spec.id)}`,
        preview,
        previewGeometry: [],
      };
    });
    res.json(records);
  });

  app.get("/api/v1/artifacts/:artifactId", (req, res) => {
    const spec = getArtifactSpec(req.params.artifactId);
    if (!spec) {
      res.status(404).json({ detail: "Artifact not found" });
      return;
    }
    const resolved = resolveSafeRepoPath(spec.relativePath);
    if (!resolved || !fs.existsSync(resolved)) {
      res.status(404).json({ detail: "Artifact file missing" });
      return;
    }
    res.download(resolved, path.basename(resolved));
  });

  app.get("/api/v1/mitigation-lab/baselines/boston-study", (_req, res) => {
    res.json(buildMitigationLabBaseline("boston"));
  });

  app.get("/api/v1/mitigation-lab/baselines/:cityId", (req, res) => {
    res.json(buildMitigationLabBaseline(req.params.cityId));
  });

  app.get("/api/v1/mitigation-lab/graph-baseline", (_req, res) => {
    res.json(buildMitigationLabGraphBaseline());
  });

  app.get("/api/v1/mitigation-lab/graph-delta/preview", (req, res) => {
    res.json(buildMitigationLabGraphDelta(Number(req.query.redundantLinks ?? 0)));
  });

  app.post("/api/v1/mitigation-lab/graph-delta", (req, res) => {
    const body = (req.body ?? {}) as { redundantLinks?: number };
    res.json(buildMitigationLabGraphDelta(Number(body.redundantLinks ?? 0)));
  });

  app.get("/api/v1/robustness/lab", (_req, res) => {
    res.json(buildRobustnessLab(2));
  });

  app.get("/api/v1/robustness/lab/preview", (req, res) => {
    res.json(buildRobustnessLab(Number(req.query.redundantLinks ?? 1)));
  });

  app.post("/api/v1/robustness/lab/experiment", (req, res) => {
    const body = (req.body ?? {}) as { redundantLinks?: number };
    res.json(buildRobustnessLab(Number(body.redundantLinks ?? 2)));
  });

  app.get("/api/v1/heat-sink-analysis", (req, res) => {
    try {
      const cityId = typeof req.query.cityId === "string" ? req.query.cityId : "custom";
      const tau = req.query.tau !== undefined ? Number(req.query.tau) : undefined;
      const fiedlerWeight = req.query.fiedlerWeight !== undefined ? Number(req.query.fiedlerWeight) : undefined;
      const seamPermeability = req.query.seamPermeability !== undefined ? Number(req.query.seamPermeability) : undefined;
      const payload = buildHeatSinkAnalysis({ cityId, tau, fiedlerWeight, seamPermeability });
      res.setHeader("Cache-Control", "no-store");
      res.json(payload);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown heat-sink analysis error";
      console.error("Heat-sink analysis failed:", error);
      res.status(500).json({
        detail: "The spectral heat-sink analysis could not be computed.",
        cityId: typeof req.query.cityId === "string" ? req.query.cityId : "custom",
      });
    }
  });

  app.get("/api/v1/cost-sources", (_req, res) => {
    res.json(listCostSources());
  });

  app.get("/api/v1/interventions", (_req, res) => {
    res.json(listInterventions());
  });

  app.get("/api/v1/scenarios", (req, res) => {
    const cityId = typeof req.query.city_id === "string" ? req.query.city_id : undefined;
    res.json(listScenarios(cityId));
  });

  app.get("/api/v1/scenarios/preview", (req, res) => {
    const cityId = typeof req.query.city_id === "string" ? req.query.city_id : "custom";
    const budgetUsd = Number(req.query.budget_usd ?? 250_000);
    const planningMode = typeof req.query.planning_mode === "string" ? req.query.planning_mode : "best_under_budget";
    const label = typeof req.query.label === "string" ? req.query.label : undefined;
    res.json(buildScenarioForBudget(cityId, budgetUsd, { label, planningMode }));
  });

  app.post("/api/v1/scenarios/what-if", (req, res) => {
    const body = (req.body ?? {}) as { cityId?: string; budgetUsd?: number; label?: string; planningMode?: string };
    const created = addCustomScenario(
      body.cityId ?? "custom",
      Number(body.budgetUsd ?? 250_000),
      body.label,
      body.planningMode,
    );
    res.status(201).json(created);
  });

  app.post("/api/v1/scenarios/reset", (req, res) => {
    const body = (req.body ?? {}) as { cityId?: string; budgetUsd?: number; label?: string; planningMode?: string };
    res.json(
      resetCustomScenarios(
        body.cityId ?? "custom",
        Number(body.budgetUsd ?? 250_000),
        body.label,
        body.planningMode,
      ),
    );
  });

  app.get("/api/v1/runs", (req, res) => {
    const cityId = typeof req.query.city_id === "string" ? req.query.city_id : undefined;
    res.json({ runs: listRuns(cityId) });
  });

  app.post("/api/v1/runs", (req, res) => {
    const body = (req.body ?? {}) as { cityId?: string; scenario?: string };
    const run = createRun(body.cityId ?? "custom", body.scenario ?? "Baseline heat atlas");
    res.status(201).json(run);
  });

  app.get("/api/v1/runs/:runId", (req, res) => {
    const run = listRuns().find((r) => r.id === req.params.runId);
    if (!run) {
      res.status(404).json({ detail: "Run not found" });
      return;
    }
    res.json({
      ...run,
      cityName: getCityProfile(run.cityId).name,
      createdAt: run.createdAt,
      notes: ["Run executed against workspace data artifacts."],
    });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const httpServer = http.createServer(app);
  const isProd = process.env.NODE_ENV === "production" && fs.existsSync(path.join(WEB_DIST, "index.html"));

  if (isProd) {
    app.use(express.static(WEB_DIST));
    app.get("/{*splat}", (_req, res) => {
      res.sendFile(path.join(WEB_DIST, "index.html"));
    });
  } else {
    const devSwCleanup = `
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: "window" });
    clients.forEach((client) => client.navigate(client.url));
  })());
});
`;
    app.get(["/dev-sw.js", "/sw.js"], (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-store, max-age=0");
      res.send(devSwCleanup);
    });

    const initViteMiddleware = async () => {
      const viteEntry = path.join(WEB_ROOT, "node_modules/vite/dist/node/index.js");
      if (!fs.existsSync(viteEntry)) {
        console.log("Installing web frontend dependencies before starting Vite middleware...");
        try {
          execFileSync("bun", ["install", "--cwd", "web", "--no-save"], {
            cwd: REPO_ROOT,
            stdio: "inherit",
          });
        } catch {
          execFileSync("npm", ["install", "--prefix", "web", "--no-audit", "--no-fund"], {
            cwd: REPO_ROOT,
            stdio: "inherit",
          });
        }
      }
      const { createServer: createViteServer } = await import(viteEntry);
      const hmrDisabled = process.env.DISABLE_HMR === "true";
      const vite = await createViteServer({
        root: WEB_ROOT,
        configFile: path.join(WEB_ROOT, "vite.config.ts"),
        server: {
          middlewareMode: true,
          hmr: hmrDisabled ? false : { server: httpServer },
          ws: !hmrDisabled,
          watch: hmrDisabled ? null : {},
        },
        appType: "spa",
      });
      return vite.middlewares;
    };

    const viteMiddlewarePromise = initViteMiddleware();
    viteMiddlewarePromise.catch((err) => {
      console.error("Failed to initialize Vite middleware:", err);
      process.exit(1);
    });

    app.use(async (req, res, next) => {
      try {
        const middlewares = await viteMiddlewarePromise;
        middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Urban Heat Democratization server listening on http://${HOST}:${PORT}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
