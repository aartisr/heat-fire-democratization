import { describe, expect, it } from "vitest";

import { buildBundledCityIds, getFirstBundledExperience, isCatalogBundled, isCityBundled } from "./city-readiness";
import type { CityExperience, CityProfile } from "./types";

const city = (overrides: Partial<CityProfile> = {}): CityProfile => ({
  id: "new-york-city",
  name: "New York City",
  region: "Northeast US",
  population: "8.8M",
  status: "Research",
  bundled: false,
  baselineTempC: 34.1,
  canopyCoverage: "22%",
  planningCostMultiplier: 1.12,
  description: "NYC package",
  ...overrides,
});

const experience = (overrides: Partial<CityExperience> = {}): CityExperience => ({
  cityId: "new-york-city",
  cityName: "New York City",
  bundled: true,
  summary: "Registered package",
  readinessLabel: "Bundled study city",
  defaultRunScenario: "Guided study run",
  defaultPackageId: "nyc-research",
  studyGuideArtifactId: "nyc-study-guide",
  exportArtifactIds: [],
  runSeedArtifactIds: [],
  starterScenarios: [],
  studyCards: [],
  spectralAvailable: true,
  availablePackageIds: ["nyc-research"],
  ...overrides,
});

describe("city readiness resolution", () => {
  it("treats the canonical catalog Ready status as bundled", () => {
    expect(isCatalogBundled(city({ bundled: true, status: "Ready" }))).toBe(true);
    expect(isCityBundled(city({ bundled: true, status: "Ready" }))).toBe(true);
  });

  it("does not infer readiness from experience enrichment", () => {
    expect(isCityBundled(city(),)).toBe(false);
  });

  it("does not let a stale false enrichment downgrade a registered catalog city", () => {
    expect(isCityBundled(city({ bundled: true }))).toBe(true);
  });

  it("does not let stale true enrichment upgrade an explicitly non-bundled catalog city", () => {
    expect(isCityBundled(city({ bundled: false, status: "Needs boundary" }))).toBe(false);
  });

  it("builds a stable union of catalog and experience readiness", () => {
    const cities = [city(), city({ id: "boston", name: "Boston", status: "Ready", bundled: true })];
    const experiences = [experience({ cityId: "new-york-city" }), experience({ cityId: "chicago", bundled: true })];
    expect([...buildBundledCityIds(cities)]).toEqual(["boston"]);
  });

  it("does not present stale false enrichment as a bundled featured experience", () => {
    expect(getFirstBundledExperience([city({ bundled: false })], [experience({ bundled: true })])).toBeUndefined();
    expect(getFirstBundledExperience([city({ bundled: true })], [experience()])?.cityId).toBe("new-york-city");
  });
});

