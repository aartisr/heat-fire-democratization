import { afterEach, describe, expect, it, vi } from "vitest";

import { API_TIMEOUT_MS, CITY_MAP_TIMEOUT_MS, HEAT_SINK_TIMEOUT_MS, ApiError, createWhatIfScenarios, getCity, getCityExperience, getCityMap, getCityReadiness, getHeatSinkAnalysis, heatSinkAnalysisQueryKey, listCities } from "./api";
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
      "custom",
    ]);
    expect(cities.find((city) => city.id === "boston")?.releaseStage).toBe("bundled");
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

  it("does not retry non-idempotent POST requests", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "service-unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json", "x-request-id": "req-503" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(createWhatIfScenarios(defaultStudyCityId, 100000)).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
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
