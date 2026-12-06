import { describe, expect, it } from "vitest";
import {
  HEAT_TIERS,
  computeTierStats,
  getHeatTier,
} from "./HeatmapInteractiveLegend";

describe("HeatmapInteractiveLegend", () => {
  it("classifies heat values into the correct priority tiers", () => {
    expect(getHeatTier(0.1)).toBe("low");
    expect(getHeatTier(0.339)).toBe("low");
    expect(getHeatTier(0.34)).toBe("moderate");
    expect(getHeatTier(0.54)).toBe("moderate");
    expect(getHeatTier(0.55)).toBe("elevated");
    expect(getHeatTier(0.719)).toBe("elevated");
    expect(getHeatTier(0.72)).toBe("critical");
    expect(getHeatTier(0.95)).toBe("critical");
  });

  it("computes accurate cell counts and area percentages", () => {
    // 10 cells: 1 critical, 2 elevated, 3 moderate, 4 low
    const priorities = new Float32Array([0.8, 0.6, 0.7, 0.4, 0.45, 0.5, 0.1, 0.2, 0.25, 0.3]);
    const stats = computeTierStats(priorities);

    expect(stats.total).toBe(10);
    expect(stats.critical.count).toBe(1);
    expect(stats.critical.pct).toBe(10);
    expect(stats.elevated.count).toBe(2);
    expect(stats.elevated.pct).toBe(20);
    expect(stats.moderate.count).toBe(3);
    expect(stats.moderate.pct).toBe(30);
    expect(stats.low.count).toBe(4);
    expect(stats.low.pct).toBe(40);
  });

  it("handles empty priority fields safely", () => {
    const stats = computeTierStats(new Float32Array([]));
    expect(stats.total).toBe(0);
    expect(stats.critical.count).toBe(0);
    expect(stats.critical.pct).toBe(0);
  });

  it("contains all 4 heat tier definitions with valid ranges and colors", () => {
    expect(HEAT_TIERS).toHaveLength(4);
    const ids = HEAT_TIERS.map((t) => t.id);
    expect(ids).toEqual(["critical", "elevated", "moderate", "low"]);
    HEAT_TIERS.forEach((tier) => {
      expect(tier.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(tier.min).toBeLessThan(tier.max);
    });
  });
});
