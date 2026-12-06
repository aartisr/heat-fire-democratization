import { describe, expect, it } from "vitest";

import {
  approximatePlaceError,
  buildAddressAdvicePlan,
  buildOutreachMessage,
  buildPersonalizedInterventions,
  buildPrintableBriefMarkdown,
  displayPlace,
  getMultilingualQuickCard,
  phaseTwoComprehensionChecks,
  simulateDiurnalComfort,
  summarizeBostonQuadrants,
} from "./address-advice";
import type { HeatSinkRankedZone } from "./types";

describe("address advice plan", () => {
  it("keeps location labels presentation-only and produces role-matched prompts", () => {
    const input = { placeLabel: "02128", cityId: "boston", placeMode: "label" as const, coarseAreaId: "central", role: "renter" as const };
    const plan = buildAddressAdvicePlan(input);

    expect(displayPlace(input)).toBe("02128");
    expect(plan).toHaveLength(3);
    expect(plan[1]?.actions.join(" ")).toContain("landlord");
  });

  it("uses a privacy-safe fallback label when a place is not supplied", () => {
    expect(displayPlace({ placeLabel: "   ", cityId: "boston", placeMode: "label", coarseAreaId: "central", role: "owner" })).toBe("your selected area");
  });

  it("rejects street addresses and retains only approximate-place modes", () => {
    expect(approximatePlaceError("123 Example Street")).toContain("not a street address");
    expect(approximatePlaceError("123 Example")).toContain("not a street address");
    expect(approximatePlaceError("42.3601, -71.0589")).toContain("not precise coordinates");
    expect(approximatePlaceError("02128")).toBeNull();
    expect(approximatePlaceError("02128-1234")).toBeNull();
    expect(approximatePlaceError("Main & First")).toBeNull();
    expect(phaseTwoComprehensionChecks).toHaveLength(3);
  });

  it("prioritizes role-, exposure-, and budget-aligned interventions", () => {
    const input = { placeLabel: "East Boston", cityId: "boston", placeMode: "label" as const, coarseAreaId: "east", role: "renter" as const };
    const zeroBudget = buildPersonalizedInterventions(input, {
      exposure: "west_glass",
      budgetTier: "zero",
      heatSeverity: "heatwave",
      sensitivities: ["cost_constrained"],
      language: "en",
    });

    expect(zeroBudget.length).toBeGreaterThanOrEqual(4);
    expect(zeroBudget[0]?.budgetTier).toBe("zero");
    expect(zeroBudget.some((item) => item.id === "cool-roof-envelope")).toBe(false);
  });

  it("simulates diurnal thermal flywheel relief when actions are checked", () => {
    const baseline = simulateDiurnalComfort({
      heatSeverity: "heatwave",
      exposure: "top_floor",
      checkedReliefC: 0,
    });
    const mitigated = simulateDiurnalComfort({
      heatSeverity: "heatwave",
      exposure: "top_floor",
      checkedReliefC: 2.6,
    });

    expect(baseline.points).toHaveLength(20);
    expect(mitigated.peakPlannedIndoorC).toBeLessThan(baseline.peakUnmitigatedIndoorC);
    expect(mitigated.estimatedIndoorPeakReliefC).toBeGreaterThan(0);
    expect(mitigated.eveningFlushHour).toBeGreaterThanOrEqual(19);
  });

  it("aggregates study zones into coarse Boston quadrants cleanly", () => {
    const zones: HeatSinkRankedZone[] = [
      { rank: 1, cellId: "c1", centroid: [-71.06, 42.32], potentialScore: 80, tier: "High", classification: "Seam", fiedlerEntry: 0.1, fiedlerLeverage: 0.2, heatKernelReachPct: 50, conductance: 0.25, resistanceProxy: 1.1, cheegerBoundary: true, coolingSink: false, estimatedReliefC: 1.2, rationale: "Central" },
      { rank: 2, cellId: "c2", centroid: [-71.01, 42.37], potentialScore: 70, tier: "High", classification: "Seam", fiedlerEntry: 0.1, fiedlerLeverage: 0.2, heatKernelReachPct: 40, conductance: 0.3, resistanceProxy: 1.0, cheegerBoundary: false, coolingSink: true, estimatedReliefC: 0.9, rationale: "North/East" },
      { rank: 3, cellId: "c3", centroid: [-71.11, 42.27], potentialScore: 60, tier: "Moderate", classification: "Corridor", fiedlerEntry: 0.1, fiedlerLeverage: 0.1, heatKernelReachPct: 30, conductance: 0.35, resistanceProxy: 0.9, cheegerBoundary: false, coolingSink: false, estimatedReliefC: 0.6, rationale: "South/West" },
    ];
    const summary = summarizeBostonQuadrants(zones);
    expect(summary).toHaveLength(5);
    expect(summary.reduce((sum, item) => sum + item.cellCount, 0)).toBe(3);
  });

  it("builds tailored outreach drafts, multilingual quick cards, and printable markdown dossiers", () => {
    const input = { placeLabel: "02128", cityId: "boston", placeMode: "label" as const, coarseAreaId: "east", role: "renter" as const };
    const profile = {
      exposure: "west_glass" as const,
      budgetTier: "diy" as const,
      heatSeverity: "heatwave" as const,
      sensitivities: ["older_adult" as const],
      language: "es" as const,
    };
    const items = buildPersonalizedInterventions(input, profile);
    const sim = simulateDiurnalComfort({ heatSeverity: "heatwave", exposure: "west_glass", checkedReliefC: 1.5 });
    const outreach = buildOutreachMessage(input, profile, [items[0]!.title]);
    const esCard = getMultilingualQuickCard("es");
    const brief = buildPrintableBriefMarkdown({
      input,
      profile,
      interventions: items,
      checkedIds: [items[0]!.id],
      simulation: sim,
      outreachDraft: outreach,
    });

    expect(outreach).toContain("02128");
    expect(outreach).toContain("Mass Save");
    expect(esCard.heading).toContain("Tarjeta");
    expect(brief).toContain("Personal & Neighborhood Cooling Brief — 02128");
    expect(brief).toContain("[x]");
  });
});
