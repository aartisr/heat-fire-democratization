import { before, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { Readable } from "node:stream";

import { createApp } from "../server.ts";
import { MAX_INTERACTIVE_GRAPH_CELLS } from "../server/heatSinkAnalysis.ts";

const catalog = JSON.parse(fs.readFileSync(new URL("../data/city_catalog.json", import.meta.url), "utf-8"));

let app;

before(async () => {
  app = createApp();
});

async function request(method, url, body) {
  const requestBody = body === undefined ? [] : [JSON.stringify(body)];
  const req = Readable.from(requestBody);
  Object.assign(req, {
    method,
    url,
    originalUrl: url,
    headers: {
      host: "localhost",
      ...(body === undefined ? {} : { "content-type": "application/json", "content-length": Buffer.byteLength(requestBody[0]) }),
    },
  });
  const res = new http.ServerResponse(req);
  const chunks = [];
  const originalEnd = res.end.bind(res);
  res.end = (chunk, ...args) => {
    if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    const result = originalEnd(...args);
    res.emit("finish");
    return result;
  };
  await new Promise((resolve, reject) => {
    res.once("finish", resolve);
    res.once("error", reject);
    app.handle(req, res, () => resolve());
  });
  const text = Buffer.concat(chunks).toString("utf-8");
  return { response: res, body: text ? JSON.parse(text) : null };
}

async function get(path) {
  return request("GET", path);
}

describe("Node HTTP city contract", () => {
  it("exposes the shared city catalog and generic workspace", async () => {
    const cities = await get("/api/v1/cities");
    assert.equal(cities.response.statusCode, 200);
    assert.deepEqual(cities.body.cities.map((city) => city.id), catalog.cities.map((city) => city.id));

    const workspaces = await get("/api/v1/workspaces");
    assert.equal(workspaces.body[0].id, "city-lab");
  });

  it("protects state-changing Node API calls in production while keeping reads public", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousAuth = process.env.UHD_ENFORCE_AUTH;
    const previousTokens = process.env.UHD_ACCESS_TOKENS;
    process.env.NODE_ENV = "production";
    delete process.env.UHD_ENFORCE_AUTH;
    delete process.env.UHD_ACCESS_TOKENS;
    const protectedApp = createApp();
    const previousApp = app;
    app = protectedApp;
    try {
      const read = await get("/api/v1/cities");
      assert.equal(read.response.statusCode, 200);
      const session = await get("/api/v1/auth/session");
      assert.equal(session.response.statusCode, 401);
      const workspaces = await get("/api/v1/workspaces");
      assert.equal(workspaces.response.statusCode, 401);
      const scenarioPreview = await get("/api/v1/scenarios/preview?city_id=boston&budget_usd=250000");
      assert.equal(scenarioPreview.response.statusCode, 200);
      const graphPreview = await get("/api/v1/mitigation-lab/graph-delta/preview?redundantLinks=2");
      assert.equal(graphPreview.response.statusCode, 200);
      const robustnessPreview = await get("/api/v1/robustness/lab/preview?edgeRetention=0.65&trials=64&redundantLinks=2");
      assert.equal(robustnessPreview.response.statusCode, 200);
      const write = await request("POST", "/api/v1/scenarios/reset", { cityId: "custom" });
      assert.equal(write.response.statusCode, 503);
    } finally {
      app = previousApp;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousAuth === undefined) delete process.env.UHD_ENFORCE_AUTH;
      else process.env.UHD_ENFORCE_AUTH = previousAuth;
      if (previousTokens === undefined) delete process.env.UHD_ACCESS_TOKENS;
      else process.env.UHD_ACCESS_TOKENS = previousTokens;
    }
  });

  it("covers every catalog city through the generic Node service", async () => {
    for (const city of catalog.cities) {
      const map = await get(`/api/v1/cities/${city.id}/map`);
      assert.equal(map.response.statusCode, 200);
      assert.equal(map.body.cityId, city.id);
      assert.equal(map.body.cityName, city.name);
      assert.ok(map.body.truthMode);
      assert.ok(Array.isArray(map.body.layerProvenance));

      const readiness = await get(`/api/v1/cities/${city.id}/readiness`);
      assert.equal(readiness.response.statusCode, 200);
      assert.equal(readiness.body.cityId, city.id);

      const heatSink = await get(`/api/v1/heat-sink-analysis?cityId=${encodeURIComponent(city.id)}`);
      assert.equal(heatSink.response.statusCode, 200);
      assert.equal(heatSink.body.cityId, city.id);
      if (heatSink.body.available) {
        assert.ok(heatSink.body.summary.totalCells <= MAX_INTERACTIVE_GRAPH_CELLS);
      }

      if (city.requiresUploadedBoundary) {
        if (city.id === "los-angeles") {
          assert.ok(map.body.boundaryGeojson?.features?.length > 0);
          assert.ok(map.body.heatGeojson?.features?.length > 0);
          assert.ok(map.body.observedHeatGeojson?.features?.length > 0);
          assert.ok(map.body.accessGeojson?.features?.length > 0);
          assert.ok(map.body.actionReadinessGeojson?.features?.length > 0);
          assert.match(String(map.body.overlayAssets?.cheegerUrl ?? ""), /cheeger_candidate\.geojson$/);
          assert.match(String(map.body.overlayAssets?.coolingAccessUrl ?? ""), /cooling_candidate\.geojson$/);
          assert.match(String(map.body.overlayAssets?.observedHeatUrl ?? ""), /heatmap_candidate\.geojson$/);
          assert.ok(map.body.thermalSources.length > 0);
          assert.ok(!String(map.body.truthMode?.headline).includes("does not yet have a bundled local map package"));
          assert.match(String(map.body.truthMode?.caution ?? ""), /review|candidate|not promoted/i);
        } else {
          assert.deepEqual(map.body.heatZones, []);
          assert.ok(Array.isArray(map.body.thermalSources));
          assert.ok(map.body.thermalSources.every((source) => source.truthStatus === "observed"));
        }
      } else {
        assert.ok(map.body.boundaryGeojson?.features?.length > 0);
        if (city.id === "houston") {
          assert.ok(map.body.heatZones.length > 0);
          assert.ok(map.body.accessZones.length > 0);
          assert.ok(map.body.heatGeojson?.features?.length > 0);
          assert.ok(map.body.accessGeojson?.features?.length > 0);
          assert.ok(map.body.actionReadinessGeojson?.features?.length > 0);
          assert.match(String(map.body.overlayAssets?.cheegerUrl ?? ""), /cheeger_candidate\.geojson$/);
          assert.match(String(map.body.overlayAssets?.coolingAccessUrl ?? ""), /cooling_candidate\.geojson$/);
          assert.ok(map.body.thermalSources.length > 0);
          // Houston is the explicitly documented promoted exception: its
          // MODIS surface is citywide, with 13 cells filled by a validated
          // spatial estimate. The runtime must expose that truth status rather
          // than relabeling the whole package as a review-only candidate.
          assert.equal(map.body.thermalSources[0].truthStatus, "observed_plus_modeled");
          assert.ok(map.body.thermalSources[0].corridorGeojson.features.length > 0);
          assert.equal(map.body.truthMode.interpretationStatus, "derived");
          assert.match(String(map.body.truthMode?.caution ?? ""), /thermal|scenario|live/i);
          assert.ok(map.body.layerProvenance.every((layer) => !String(layer.filePath ?? "").includes("/Users/")));
        }
      }
    }
  });

  it("resolves every configured alias without cross-city fallback", async () => {
    for (const city of catalog.cities) {
      for (const alias of city.aliases ?? []) {
        const map = await get(`/api/v1/cities/${encodeURIComponent(alias)}/map`);
        assert.equal(map.response.statusCode, 200);
        assert.equal(map.body.cityId, city.id);
      }
    }
  });

  it("serves a checksum-registered onboarding boundary without a manual artifact entry", async () => {
    const map = await get("/api/v1/cities/bengaluru/map");
    assert.equal(map.response.statusCode, 200);
    assert.equal(map.body.cityId, "bengaluru");
    assert.ok(map.body.boundaryGeojson?.features?.length > 0);
    assert.deepEqual(map.body.heatZones, []);
    assert.equal(map.body.thermalSources.length, 1);
    assert.equal(map.body.thermalSources[0].truthStatus, "observed");
    assert.equal(map.body.heatGeojson, null);
    assert.equal(map.body.actionReadinessGeojson, null);
    assert.ok(map.body.bounds);
    assert.ok(map.body.bounds.minLng > 77 && map.body.bounds.maxLng < 78);
    assert.ok(map.body.bounds.minLat > 12 && map.body.bounds.maxLat < 14);
    assert.match(String(map.body.truthMode?.headline), /reviewed observed thermal evidence/i);

    const cities = await get("/api/v1/cities");
    const bengaluru = cities.body.cities.find((city) => city.id === "bengaluru");
    assert.equal(bengaluru?.boundaryAvailable, true);
    assert.equal(bengaluru?.status, "Research");
  });

  it("serves NYC from its registered package without falling back to Boston", async () => {
    const map = await get("/api/v1/cities/new-york-city/map");
    assert.equal(map.response.statusCode, 200);
    assert.equal(map.body.cityId, "new-york-city");
    assert.ok(map.body.heatZones.length > 0);
    assert.ok(map.body.accessZones.length > 0);
    assert.ok(map.body.thermalSources.length >= 1);
    assert.ok(map.body.thermalSources.every((source) => !String(source.filePath).includes("boston")));

    const advice = await get("/api/v1/address-advice/cities/new-york-city");
    assert.equal(advice.body.cityId, "new-york-city");
    assert.equal(advice.body.spectralStatus, "available");
    assert.ok(advice.body.layers.every((layer) => !String(layer.artifactUrl ?? "").includes("boston")));
  });

  it("uses an explicit neutral state when a city is omitted", async () => {
    const result = await get("/api/v1/heat-sink-analysis");
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.body.cityId, "custom");
    assert.equal(result.body.available, false);
  });

  it("selects LA thermal source metadata instead of its scene inventory", async () => {
    const result = await get("/api/v1/cities/los-angeles/map");
    assert.equal(result.response.statusCode, 200);
    assert.ok(result.body.boundaryGeojson?.features?.length > 0);
    assert.equal(result.body.thermalSources.length, 1);
    assert.equal(result.body.thermalSources[0].id, "landsat-summer-2024-median-composite");
    assert.ok(!String(result.body.narrative).includes("does not yet have a local GeoJSON analysis bundle"));
  });

  it("exposes the generic onboarding contract through the Node development server", async () => {
    const result = await get("/api/v1/cities/new-york-city/onboarding-contract");
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.body.cityId, "new-york-city");
    assert.equal(result.body.status, "ready");
    assert.equal(result.body.ready, true);
    assert.deepEqual(result.body.checks.map((check) => check.id), [
      "city-profile",
      "geographic-envelope",
      "boundary",
      "boundary-promotion",
      "evidence-package",
      "spectral-triad",
      "action-readiness",
      "thermal-metadata",
      "thermal-acquisition-plan",
    ]);
  });

  it("applies the configured jurisdiction gate without city-specific route logic", async () => {
    const before = await get("/api/v1/cities/bengaluru/onboarding-contract");
    const scopeBefore = before.body.checks.find((check) => check.id === "jurisdiction-scope");
    assert.equal(before.body.status, "upload_first");
    assert.equal(scopeBefore?.status, "ready");
    assert.equal(scopeBefore?.detail, "Study scope is explicitly set to Greater Bengaluru Area.");
    assert.equal(before.body.checks.find((check) => check.id === "boundary-promotion")?.status, "ready");
    assert.equal(before.body.checks.find((check) => check.id === "thermal-acquisition-plan")?.status, "review_required");
    assert.deepEqual(before.body.onboardingGates, {
      boundaryPromotion: true,
      boundaryPromotionStatus: "approved",
      thermalAcquisition: false,
      thermalAcquisitionStatus: "processing_approved",
    });
    assert.equal(before.body.capabilities.thermal, true);
    assert.equal(before.body.activationSla.achieved, true);
    assert.equal(before.body.activationSla.targetMinutes, 30);
    assert.equal(before.body.activationSla.scope, "interactive_city_workspace");
    assert.equal(before.body.activationSla.milestones.at(-1).status, "review_required");
    assert.equal(before.body.candidateEvidence.length, 0);

    const inherited = await request("POST", "/api/v1/cities/onboard", {
      cityId: "bengaluru",
      name: "Bengaluru",
      boundarySource: "upload",
      boundary_geojson_text: JSON.stringify({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[[77.5, 12.9], [77.6, 12.9], [77.6, 13], [77.5, 12.9]]] },
        properties: {},
      }),
    });
    assert.equal(inherited.response.statusCode, 201);

    const invalid = await request("POST", "/api/v1/cities/onboard", {
      cityId: "bengaluru",
      name: "Bengaluru",
      boundarySource: "upload",
      jurisdictionId: "bengaluru-urban-district",
      jurisdictionType: "district",
      boundary_geojson_text: JSON.stringify({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[[77.5, 12.9], [77.6, 12.9], [77.6, 13], [77.5, 12.9]]] },
        properties: {},
      }),
    });
    assert.equal(invalid.response.statusCode, 400);
    assert.match(String(invalid.body.detail), /jurisdiction/i);

    const valid = await request("POST", "/api/v1/cities/onboard", {
      cityId: "bengaluru",
      name: "Bengaluru",
      boundarySource: "upload",
      jurisdictionId: "greater-bengaluru-area",
      jurisdictionType: "greater_bengaluru_area",
      boundary_geojson_text: JSON.stringify({
        type: "Feature",
        geometry: { type: "Polygon", coordinates: [[[77.5, 12.9], [77.6, 12.9], [77.6, 13], [77.5, 12.9]]] },
        properties: {},
      }),
    });
    assert.equal(valid.response.statusCode, 201);
    assert.equal(valid.body.city.status, "Research");
    assert.equal(valid.body.city.baselineTempC, null);
    const after = await get("/api/v1/cities/bengaluru/onboarding-contract");
    assert.equal(after.body.checks.find((check) => check.id === "jurisdiction-scope")?.status, "ready");
    assert.equal(after.body.status, "upload_first");
  });

  it("keys mitigation baselines by city and reports missing evidence explicitly", async () => {
    const result = await get("/api/v1/mitigation-lab/baselines/new-york-city");
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.body.id, "new-york-city-study-aggregate");
    assert.ok(result.body.provenance.some((item) => String(item).includes("cooling_access.geojson")));
  });

  it("registers uploaded boundaries without city-specific branching", async () => {
    const response = await request("POST", "/api/v1/cities/onboard", {
        name: "Test Contract City",
        boundarySource: "upload",
        boundary_geojson_text: JSON.stringify({
          type: "Feature",
          geometry: { type: "Polygon", coordinates: [[[-1, 50], [0, 50], [0, 51], [-1, 51], [-1, 50]]] },
          properties: {},
        }),
    });
    assert.equal(response.response.statusCode, 201);
    assert.equal(response.body.city.id, "test-contract-city");
    assert.equal(response.body.boundary_available, true);
    assert.equal(response.body.boundary_path, null);
  });

  it("rejects unsafe upload extensions even when the payload parses", async () => {
    const response = await request("POST", "/api/v1/cities/unsafe-upload-test/data-registration/upload", {
      role: "bottleneckOverlay",
      fileName: "overlay.html",
      content: JSON.stringify({
        type: "FeatureCollection",
        features: [],
      }),
    });
    assert.equal(response.response.statusCode, 422);
    assert.match(String(response.body.detail), /extension/i);
  });

  it("lists unique artifact records across all registered city packages", async () => {
    const result = await get("/api/v1/artifacts");
    const ids = result.body.map((artifact) => artifact.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.includes("boston-thermal-metadata"));
  });

  it("uses each thermal raster's exact georeferenced footprint", async () => {
    const result = await get("/api/v1/cities/boston/map");
    assert.equal(result.response.statusCode, 200);
    assert.ok(result.body.thermalSources.length >= 1);
    for (const source of result.body.thermalSources) {
      assert.deepEqual(source.gridBoundsWgs84, source.bounds && [source.bounds.minLng, source.bounds.minLat, source.bounds.maxLng, source.bounds.maxLat]);
    }
  });

  it("always returns an explicit study edge for the bundled city", async () => {
    const result = await get("/api/v1/cities/boston/map");
    assert.equal(result.response.statusCode, 200);
    assert.equal(result.body.studyAreaGeojson.type, "FeatureCollection");
    assert.ok(result.body.studyAreaGeojson.features.length > 0);
    const studyGeometry = result.body.studyAreaGeojson.features[0].geometry;
    assert.equal(studyGeometry.type, "Polygon");
    const boundaryPoints = [];
    const collectPoints = (node) => {
      if (!Array.isArray(node)) return;
      if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
        boundaryPoints.push(node);
        return;
      }
      node.forEach(collectPoints);
    };
    result.body.boundaryGeojson.features.forEach((feature) => collectPoints(feature.geometry.coordinates));
    const boundaryBounds = boundaryPoints.reduce((bounds, point) => ({
        minLng: Math.min(bounds.minLng, point[0]),
        minLat: Math.min(bounds.minLat, point[1]),
        maxLng: Math.max(bounds.maxLng, point[0]),
        maxLat: Math.max(bounds.maxLat, point[1]),
      }), { minLng: Infinity, minLat: Infinity, maxLng: -Infinity, maxLat: -Infinity });
    assert.deepEqual(studyGeometry.coordinates[0], [
      [boundaryBounds.minLng, boundaryBounds.minLat],
      [boundaryBounds.maxLng, boundaryBounds.minLat],
      [boundaryBounds.maxLng, boundaryBounds.maxLat],
      [boundaryBounds.minLng, boundaryBounds.maxLat],
      [boundaryBounds.minLng, boundaryBounds.minLat],
    ]);
    assert.equal(result.body.boundaryGeojson.type, "FeatureCollection");
    assert.ok(result.body.boundaryGeojson.features.length > 0);
    assert.equal(result.body.thermalSourceFootprintGeojson.features[0].properties.name, "Boston Source Acquisition Footprint");
  });

  it("preserves nonzero Cheeger scores in the generic registered-city map contract", async () => {
    const result = await get("/api/v1/cities/boston/map");
    const features = result.body.heatGeojson.features;
    assert.ok(features.length > 0);
    const scores = features.map((feature) => Number(feature.properties.priority));
    assert.ok(scores.every((score) => Number.isFinite(score)));
    assert.ok(Math.max(...scores) > 0);
  });

  it("keeps cooling constraints and thermal truth labels in the correct domains", async () => {
    const result = await get("/api/v1/cities/boston/map");
    const cooling = result.body.accessGeojson.features;
    assert.ok(cooling.length > 0);
    for (const feature of cooling.slice(0, 10)) {
      const rawAccess = Number(feature.properties.cooling_access_score);
      const constraint = Number(feature.properties.cooling_access);
      assert.equal(constraint, Number(feature.properties.cooling_sink_resistance_proxy));
      assert.ok(Math.abs(constraint - (100 - rawAccess)) < 1e-6);
    }
    for (const source of result.body.thermalSources) {
      assert.match(source.truthStatus, /^observed/);
      assert.ok(source.capturedAt);
    }
  });

  it("returns a dedicated action-readiness surface instead of reusing Cheeger geometry", async () => {
    const result = await get("/api/v1/cities/boston/map");
    assert.equal(result.response.statusCode, 200);
    assert.ok(result.body.actionReadinessGeojson);
    assert.ok(result.body.actionReadinessGeojson.features.length > 0);
    assert.ok(result.body.actionReadinessGeojson.features.some((feature) => "street_intervention_signal" in feature.properties));
  });

  it("loads a manifest-backed city map without invoking the expensive graph endpoint", async () => {
    const startedAt = performance.now();
    const result = await get("/api/v1/cities/boston/map");
    const elapsedMs = performance.now() - startedAt;
    assert.equal(result.response.statusCode, 200);
    assert.ok(elapsedMs < 8000, `base map took ${Math.round(elapsedMs)}ms`);
    assert.equal(result.body.heatSinkPointsGeojson, null);
    assert.ok(result.body.thermalSources.length > 0);
  });

  it("loads the registered NYC map from its manifest within the client timeout budget", async () => {
    const startedAt = performance.now();
    const result = await get("/api/v1/cities/new-york-city/map");
    const elapsedMs = performance.now() - startedAt;
    assert.equal(result.response.statusCode, 200);
    assert.ok(elapsedMs < 8000, `NYC base map took ${Math.round(elapsedMs)}ms`);
    assert.ok(result.body.boundaryGeojson?.features?.length > 0);
    assert.ok(result.body.heatGeojson?.features?.length > 0);
    assert.ok(result.body.accessGeojson?.features?.length > 0);
    assert.ok(result.body.actionReadinessGeojson?.features?.length > 0);
    assert.ok(result.body.actionReadinessGeojson.features.some((feature) => "street_intervention_signal" in feature.properties));
    assert.notEqual(result.body.actionReadinessGeojson.features[0].id, result.body.heatGeojson.features[0].id);
    assert.ok(result.body.thermalSources.length > 0);
    assert.equal(result.body.heatSinkPointsGeojson, null);
  });
});
