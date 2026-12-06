import { describe, expect, it } from "vitest";

import { OverlayService } from "./OverlayService";
import { ValidationService } from "./ValidationService";
import type { CityMapOverlay } from "../types";

const overlay = (id: string, score: number): CityMapOverlay => ({
  id,
  label: `Overlay ${id}`,
  score,
  scoreClass: score >= 80 ? "High" : score >= 50 ? "Medium" : "Low",
  points: [{ x: score, y: score }],
  properties: { centroid_lng: score, centroid_lat: score + 1 },
});

describe("OverlayService", () => {
  it("classifies, filters, sorts, and summarizes overlays consistently", () => {
    const overlays = [overlay("low", 20), overlay("high", 90), overlay("medium", 60)];

    expect(OverlayService.getSeverity(90)).toBe("high");
    expect(OverlayService.getSeverity(60)).toBe("medium");
    expect(OverlayService.getSeverity(20)).toBe("low");
    expect(OverlayService.filterBySeverity(overlays, "high").map((item) => item.id)).toEqual(["high"]);
    expect(OverlayService.sortByScore(overlays).map((item) => item.id)).toEqual(["high", "medium", "low"]);
    expect(OverlayService.getStats(overlays)).toMatchObject({ total: 3, ranked: 3, highSeverity: 1, mediumSeverity: 1, lowSeverity: 1, avgScore: 56.666666666666664 });
  });

  it("handles flagged and centroid-less overlays without throwing", () => {
    const flagged = { ...overlay("flagged", 0), properties: {} };
    expect(OverlayService.isFlagged(flagged)).toBe(true);
    expect(OverlayService.getCentroid(flagged)).toBeNull();
    expect(OverlayService.isValid(null)).toBe(false);
    expect(OverlayService.areEqual(flagged, flagged)).toBe(true);
  });
});

describe("ValidationService", () => {
  it("rejects malformed coordinates, overlays, and scenarios", () => {
    expect(ValidationService.validateCoordinate("not-a-number", 42).valid).toBe(false);
    expect(ValidationService.validateOverlay({ id: "x" }).valid).toBe(false);
    expect(ValidationService.validateScenario({ id: "scenario", actions: [] }).valid).toBe(false);
  });

  it("validates thermal ordering and accepts a complete map contract", () => {
    const invalidThermal = ValidationService.validateThermalSource({
      id: "thermal",
      sourceName: "Fixture",
      minTempC: 40,
      meanTempC: 30,
      maxTempC: 35,
      thresholdTempC: 32,
    });
    expect(invalidThermal.valid).toBe(false);
    expect(invalidThermal.errors).toContain("Minimum temperature cannot be greater than mean temperature");

    const map = ValidationService.validateCityMapData({
      overlays: [overlay("heat", 72)],
      thermalSources: [],
    });
    expect(map).toEqual({ valid: true, errors: [], warnings: [] });
  });
});
