import { afterEach, describe, expect, it, vi } from "vitest";

import { API_TIMEOUT_MS, CITY_MAP_TIMEOUT_MS, HEAT_SINK_TIMEOUT_MS, ApiError, createWhatIfScenarios, getCity, getCityExperience, getCityMap, getCityReadiness, getHeatSinkAnalysis, getMitigationLabGraphDelta, heatSinkAnalysisQueryKey, listCities, previewWhatIfScenario, runRobustnessExperiment } from "./api";
import { defaultStudyCityId } from "./study-city";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("api client", () => {
  it("gives map payloads a bounded timeout larger than metadata requests", () => {
    expect(CITY_MAP_TIMEOUT_MS).toBeGreaterThan(API_TIMEOUT_MS);
    expect(CITY_MAP_TIMEOUT_MS).toBe(45_000);
  });

  it("uses one canonical identity and bounded cold-start timeout for heat-sink requests", () => {
    expect(HEAT_SINK_TIMEOUT_MS).toBe(45_000);
    expect(heatSinkAnalysisQueryKey({ cityId: "boston" })).toEqual(
      heatSinkAnalysisQueryKey({ cityId: "boston", tau: 1.2, fiedlerWeight: 0.55, seamPermeability: 0.65 }),
    );
  });

  it("cancels obsolete heat-sink requests when parameters change", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    const request = getHeatSinkAnalysis({ cityId: "boston" }, controller.signal);
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("cancels a stale city-map download when the caller changes scope", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    const request = getCityMap("boston", controller.signal);
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("cancels an obsolete scenario preview when the city scope changes", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation((_input, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("cancelled", "AbortError")), { once: true });
    }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    const request = previewWhatIfScenario("boston", 120_000, "benchmark_share", undefined, controller.signal);
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("normalizes missing runtime collections before components consume them", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ cityId: "boston", cityName: "Boston" }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ cityId: "boston", cityName: "Boston" }), { status: 200, headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ cityId: "boston", cityName: "Boston" }), { status: 200, headers: { "Content-Type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);

    const experience = await getCityExperience("boston");
    const readiness = await getCityReadiness("boston");
    const map = await getCityMap("boston");

    expect(experience.availablePackageIds).toEqual([]);
    expect(experience.studyCards).toEqual([]);
    expect(readiness.checks).toEqual([]);
    expect(map.thermalSources).toEqual([]);
    expect(map.heatZones).toEqual([]);
    expect(map.accessZones).toEqual([]);
  });

  it("retries idempotent GET requests on transient failures", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: "temporary" } }), {
          status: 503,
          headers: { "Content-Type": "application/json", "x-request-id": "req-1" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ cities: [{ id: defaultStudyCityId, name: "Study city" }] }), {
          status: 200,
          headers: { "Content-Type": "application/json", "x-request-id": "req-2" },
        }),
      );

    vi.stubGlobal("fetch", fetchMock);

    const cities = await listCities();

    expect(cities).toHaveLength(1);
    expect(cities[0]?.id).toBe(defaultStudyCityId);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("uses the bundled canonical catalog when API and static fallback are unavailable", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new TypeError("network unavailable"));
    vi.stubGlobal("fetch", fetchMock);

    const cities = await listCities();

    expect(cities.map((city) => city.id)).toEqual([
      "boston",
      "new-york-city",
      "chicago",
      "los-angeles",
      "houston",
      "bengaluru",
      "custom",
    ]);
    expect(cities.find((city) => city.id === "boston")?.releaseStage).toBe("bundled");
    expect(cities.find((city) => city.id === "bengaluru")?.baselineTempC).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("throws ApiError for non-retryable status failures", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "not-found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", "x-request-id": "req-404" },
      }),
    );
    vi.stubGlobal(
      "fetch",
      fetchMock,
    );

    try {
      await getCity("missing-city");
      throw new Error("Expected getCity to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 404, requestId: "req-404" });
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("generates public what-if scenarios through the deployment-safe read-only contract", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ id: "preview-safe" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await createWhatIfScenarios(defaultStudyCityId, 100000, {
      label: "Boston starter",
      presetKey: "starter",
      planningMode: "evidence_first",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0];
    const url = new URL(String(requestUrl), "https://example.test");
    expect(url.pathname).toBe("/api/v1/scenarios/preview");
    expect(url.searchParams.get("city_id")).toBe(defaultStudyCityId);
    expect(url.searchParams.get("budget_usd")).toBe("100000");
    expect(url.searchParams.get("planning_mode")).toBe("evidence_first");
    expect(url.searchParams.get("label")).toBe("Boston starter");
    expect(url.searchParams.get("preset_key")).toBe("starter");
    expect(requestInit?.method).toBe("GET");
  });

  it("routes every public interactive computation through idempotent preview contracts", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await getMitigationLabGraphDelta(2);
    await runRobustnessExperiment({ edgeRetention: 0.65, trials: 512, redundantLinks: 3 });

    const requests = fetchMock.mock.calls.map(([requestUrl, requestInit]) => ({
      url: new URL(String(requestUrl), "https://example.test"),
      method: requestInit?.method,
    }));
    expect(requests).toHaveLength(2);
    expect(requests[0]?.url.pathname).toBe("/api/v1/mitigation-lab/graph-delta/preview");
    expect(requests[0]?.url.searchParams.get("redundantLinks")).toBe("2");
    expect(requests[0]?.method).toBe("GET");
    expect(requests[1]?.url.pathname).toBe("/api/v1/robustness/lab/preview");
    expect(requests[1]?.url.searchParams.get("edgeRetention")).toBe("0.65");
    expect(requests[1]?.url.searchParams.get("trials")).toBe("512");
    expect(requests[1]?.url.searchParams.get("redundantLinks")).toBe("3");
    expect(requests[1]?.method).toBe("GET");
  });

  it("requests heat-sink analysis with spectral diffusion parameters", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          cityId: "boston",
          cityName: "Boston",
          available: true,
          parameters: { tau: 1.5, fiedlerWeight: 0.6, seamPermeability: 0.7 },
          summary: {
            totalCells: 117,
            highPotentialCells: 48,
            peakPotentialCells: 18,
            peakPotentialScore: 98.9,
            meanConductance: 0.214,
            baselineLambda2: 0.032,
            effectiveLambda2: 0.05,
            bridgeableCells: 22,
            reachableSharePct: 61.5,
          },
          boundaryGeojson: null,
          cellsGeojson: { type: "FeatureCollection", features: [] },
          heatmapPointsGeojson: { type: "FeatureCollection", features: [] },
          rankedZones: [],
          methodology: [],
          limitations: [],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const payload = await getHeatSinkAnalysis({
      cityId: "boston",
      tau: 1.5,
      fiedlerWeight: 0.6,
      seamPermeability: 0.7,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/v1/heat-sink-analysis?cityId=boston&tau=1.5&fiedlerWeight=0.6&seamPermeability=0.7",
      expect.any(Object),
    );
    expect(payload.summary.effectiveLambda2).toBe(0.05);
    expect(payload.summary.totalCells).toBe(117);
  });
});
