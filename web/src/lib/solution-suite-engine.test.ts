import { describe, expect, it } from "vitest";

import {
  buildDualComponentSpectralExportPayload,
  computeDualComponentSpectrum,
  computeOlsValidation,
  computeOverpassLaplacianPreview,
  parseSensorCsv,
} from "./solution-suite-engine";

describe("solution suite mathematical engine", () => {
  it("computes exact OLS regression and high alignment on positively correlated stations", () => {
    const result = computeOlsValidation([
      { id: "S1", name: "Park", stationType: "NOAA", observedTempC: 28.0, modeledSpectralStress: 0.2, coolingAccessScore: 85 },
      { id: "S2", name: "Mid", stationType: "EPA", observedTempC: 31.0, modeledSpectralStress: 0.5, coolingAccessScore: 55 },
      { id: "S3", name: "Warm", stationType: "EPA", observedTempC: 34.0, modeledSpectralStress: 0.8, coolingAccessScore: 30 },
      { id: "S4", name: "Hot", stationType: "Mobile", observedTempC: 35.5, modeledSpectralStress: 0.95, coolingAccessScore: 15 },
    ]);

    expect(result.pearsonR).toBeGreaterThan(0.99);
    expect(result.rSquared).toBeGreaterThan(0.99);
    expect(result.readinessLabel).toBe("High Alignment (Study-Ready)");
    expect(result.pValueLabel).toBe("< 0.001");
  });

  it("parses user-supplied CSV sensor transects cleanly", () => {
    const rows = parseSensorCsv("name,temp_c,modeled_stress,access\nMaverick Sq,35.4,0.89,22\nJamaica Pond,27.9,0.21,88");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.name).toBe("Maverick Sq");
    expect(rows[1]?.coolingAccessScore).toBe(88);
  });

  it("recovers inland bottleneck gap under component-aware Laplacian when naive Laplacian collapses onto harbor bridge", () => {
    const lowBridge = computeDualComponentSpectrum(0.15);
    expect(lowBridge.naiveLambda2).toBeLessThan(lowBridge.awareLambda2);
    expect(lowBridge.falsePositiveIslandSplit).toBe(true);
    expect(lowBridge.awareCutEdgeCount).toBeGreaterThan(0);

    const exported = buildDualComponentSpectralExportPayload({
      result: lowBridge,
      filterMode: "component_aware",
      exportedAt: "2026-11-30T22:55:00.000Z",
    });
    expect(exported.schemaVersion).toBe("1.0.0");
    expect(exported.parameters.activeFilterMode).toBe("component_aware");
    expect(exported.nodes).toHaveLength(12);
    expect(exported.spectralMetrics.awareLambda2).toBe(lowBridge.awareLambda2);
  });

  it("produces Cheeger inequality brackets consistent with lambda2", () => {
    const preview = computeOverpassLaplacianPreview(0.142, 4210);
    expect(preview.spectrum[0]).toBe(0);
    expect(preview.cheegerLower).toBeLessThanOrEqual(preview.lambda2);
    expect(preview.cheegerUpper).toBeGreaterThan(preview.lambda2);
  });
});
