import { describe, expect, it } from "vitest";

import {
  analyzeCheegerSpectralGraph,
  buildCheegerSpectralExportPayload,
  buildThermalHeatmapField,
  computeBottleneckThermalSummary,
  getSpectralClusterSummaries,
  sampleIdwSurfaceTemp,
} from "./cheeger-spectral-engine";

describe("cheeger spectral graph engine & structured JSON export", () => {
  it("satisfies Cheeger inequality bounds and raises lambda2 when adding a cooling bridge", () => {
    const baseline = analyzeCheegerSpectralGraph({
      presetId: "boston-corridor",
      bridgeConductance: 0.45,
      extraBridges: [],
    });

    expect(baseline.inequalityHolds).toBe(true);
    expect(baseline.cheegerConstant).toBeGreaterThanOrEqual(baseline.cheegerLowerBound - 1e-6);
    expect(baseline.cheegerConstant).toBeLessThanOrEqual(baseline.cheegerUpperBound + 1e-6);
    expect(baseline.activeCutEdgeCount).toBeGreaterThan(0);

    const bridged = analyzeCheegerSpectralGraph({
      presetId: "boston-corridor",
      bridgeConductance: 0.45,
      extraBridges: [{ source: "N3", target: "C2" }],
    });

    expect(bridged.lambda2).toBeGreaterThan(baseline.lambda2);
  });

  it("serializes a self-documenting, reproducible JSON payload for researchers", () => {
    const extraBridges = [{ source: "H1", target: "K1" }];
    const analysis = analyzeCheegerSpectralGraph({
      presetId: "two-cluster-bottleneck",
      bridgeConductance: 0.6,
      extraBridges,
      manualCutIndex: 6,
    });

    const payload = buildCheegerSpectralExportPayload({
      analysis,
      projectionMode: "spectral",
      bridgeConductance: 0.6,
      extraBridges,
      manualCutIndex: 6,
      exportedAt: "2026-11-30T22:55:00.000Z",
    });

    const roundtrip = JSON.parse(JSON.stringify(payload)) as typeof payload;
    expect(roundtrip.schemaVersion).toBe("1.0.0");
    expect(roundtrip.exportedAt).toBe("2026-11-30T22:55:00.000Z");
    expect(roundtrip.parameters.presetId).toBe("two-cluster-bottleneck");
    expect(roundtrip.parameters.projectionMode).toBe("spectral");
    expect(roundtrip.parameters.extraBridges).toEqual(extraBridges);
    expect(roundtrip.spectralMetrics.activeCutIndex).toBe(6);
    expect(roundtrip.nodes).toHaveLength(analysis.nodes.length);
    expect(roundtrip.edges).toHaveLength(analysis.edges.length);
    expect(roundtrip.cheegerSweepCurve).toHaveLength(analysis.sweep.length);
    expect(
      roundtrip.partitions.partitionSNodeIds.length + roundtrip.partitions.partitionSBarNodeIds.length,
    ).toBe(analysis.nodes.length);
    expect(roundtrip.edges.some((e) => e.isUserAdded)).toBe(true);
    expect(roundtrip.edges.some((e) => e.isCutEdge)).toBe(true);
  });

  it("groups all graph nodes into three non-overlapping spectral gap bottleneck clusters", () => {
    const analysis = analyzeCheegerSpectralGraph({
      presetId: "boston-corridor",
      bridgeConductance: 0.45,
      extraBridges: [],
    });

    const summaries = getSpectralClusterSummaries(analysis);
    expect(summaries).toHaveLength(3);
    const totalCount = summaries.reduce((sum, item) => sum + item.count, 0);
    expect(totalCount).toBe(analysis.nodes.length);
    expect(summaries.find((item) => item.key === "gap-seam")?.count).toBeGreaterThan(0);
    expect(summaries.find((item) => item.key === "heat-core")?.meanFiedlerV2).toBeLessThan(0);
    expect(summaries.find((item) => item.key === "cool-sink")?.meanFiedlerV2).toBeGreaterThan(0);
  });

  it("interpolates a bounded IDW urban surface temperature field and quantifies bottleneck thermal jumps", () => {
    const field = buildThermalHeatmapField({
      points: [
        { x: 100, y: 100, surfaceTempC: 41.2 },
        { x: 500, y: 300, surfaceTempC: 30.8 },
      ],
      bounds: { left: 42, top: 72, width: 544, height: 360 },
      cols: 28,
      rows: 18,
    });

    expect(field.cells).toHaveLength(28 * 18);
    expect(field.values).toHaveLength(28 * 18);
    expect(field.minTempC).toBeGreaterThanOrEqual(30.8);
    expect(field.maxTempC).toBeLessThanOrEqual(41.2);
    expect(field.maxTempC).toBeGreaterThan(field.minTempC);

    const nearHot = sampleIdwSurfaceTemp(100, 100, [
      { x: 100, y: 100, surfaceTempC: 41.2 },
      { x: 500, y: 300, surfaceTempC: 30.8 },
    ]);
    const nearCool = sampleIdwSurfaceTemp(500, 300, [
      { x: 100, y: 100, surfaceTempC: 41.2 },
      { x: 500, y: 300, surfaceTempC: 30.8 },
    ]);
    expect(nearHot).toBeGreaterThan(nearCool);

    const analysis = analyzeCheegerSpectralGraph({
      presetId: "boston-corridor",
      bridgeConductance: 0.45,
      extraBridges: [],
    });
    const thermal = computeBottleneckThermalSummary(analysis);
    expect(thermal.maxCutDeltaTempC).toBeGreaterThan(0);
    expect(thermal.meanCutDeltaTempC).toBeGreaterThan(0);
    expect(thermal.thermalDivideC).toBeGreaterThan(0);
  });
});
