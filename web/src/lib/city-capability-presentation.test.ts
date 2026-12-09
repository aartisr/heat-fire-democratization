import { describe, expect, it } from "vitest";

import { deriveCityCapabilityPresentation } from "./city-capability-presentation";
import type { CityOnboardingContract, CityProfile } from "./types";

function profile(name: string, boundaryAvailable: boolean): CityProfile {
  return {
    id: name.toLowerCase().replaceAll(" ", "-"), name, region: "Test region", population: "Unknown",
    status: "Research", bundled: false, boundaryAvailable, baselineTempC: null,
    canopyCoverage: "Unknown", planningCostMultiplier: 1, description: "Test profile",
  };
}

function contract(overrides: Partial<CityOnboardingContract> = {}): CityOnboardingContract {
  return {
    cityId: "test-city", cityName: "Test City", status: "upload_first", ready: false,
    bundled: false, contractVersion: 1, releaseStage: "upload_first", readinessLabel: "Upload-first city",
    evidenceScope: "upload_first",
    activationSla: {
      contractVersion: 1, targetMinutes: 30, scope: "interactive_city_workspace",
      status: "waiting_for_scope_or_boundary", achieved: false,
      milestones: [
        { id: "workspace", label: "City workspace", status: "ready", targetMinutes: 2, detail: "Ready" },
        { id: "scope-and-boundary", label: "Scope and boundary map", status: "waiting", targetMinutes: 20, detail: "Waiting" },
        { id: "thermal-evidence", label: "Thermal evidence", status: "background", targetMinutes: null, detail: "Background" },
        { id: "full-study-release", label: "Full study release", status: "review_required", targetMinutes: null, detail: "Review" },
      ],
      excludedFromSla: [], promise: "Test activation promise",
    },
    capabilities: { catalog: true, boundary: false, spectral: false, actionReadiness: false, thermal: false },
    candidateEvidence: [], checks: [], errors: [], warnings: [], nextSteps: [],
    ...overrides,
  };
}

describe("city capability presentation contract", () => {
  it("shows a verified boundary without inventing heat evidence or scenario readiness", () => {
    const result = deriveCityCapabilityPresentation({
      cityName: "Bengaluru",
      profile: profile("Bengaluru", true),
      onboarding: contract({ capabilities: { catalog: true, boundary: true, spectral: false, actionReadiness: false, thermal: false } }),
    });
    expect(result.state).toBe("boundary_ready");
    expect(result.canOpenAtlas).toBe(true);
    expect(result.canPlanScenarios).toBe(false);
    expect(result.title).toBe("Bengaluru: study boundary ready");
    expect(result.metrics.map((item) => item.value)).not.toContain("0");
  });

  it("keeps a non-promoted candidate visibly under review", () => {
    const result = deriveCityCapabilityPresentation({
      cityName: "Bengaluru",
      profile: profile("Bengaluru", true),
      onboarding: contract({
        capabilities: { catalog: true, boundary: true, spectral: false, actionReadiness: false, thermal: false },
        candidateEvidence: [{ id: "thermal", label: "Thermal candidate", status: "review_required", detail: "Not promoted" }],
      }),
    });
    expect(result.state).toBe("candidate_review");
    expect(result.narrative).toContain("Candidate data is not presented as released heat evidence");
    expect(result.metrics).toContainEqual({ value: "In review", label: "local heat evidence" });
  });

  it("enables city-specific scenarios only for released action-ready evidence", () => {
    const result = deriveCityCapabilityPresentation({
      cityName: "Example City",
      profile: { ...profile("Example City", true), bundled: true, status: "Ready" },
      onboarding: contract({
        status: "ready", ready: true, bundled: true, releaseStage: "bundled", evidenceScope: "full_study",
        capabilities: { catalog: true, boundary: true, spectral: true, actionReadiness: true, thermal: true },
      }),
    });
    expect(result.state).toBe("released");
    expect(result.canPlanScenarios).toBe(true);
    expect(result.atlasActionLabel).toBe("Explore released evidence");
  });

  it("shows promoted thermal evidence without unlocking priority claims or scenarios", () => {
    const result = deriveCityCapabilityPresentation({
      cityName: "Bengaluru",
      profile: profile("Bengaluru", true),
      onboarding: contract({
        capabilities: { catalog: true, boundary: true, spectral: false, actionReadiness: false, thermal: true },
      }),
    });
    expect(result.state).toBe("thermal_ready");
    expect(result.hasReleasedEvidence).toBe(true);
    expect(result.canOpenAtlas).toBe(true);
    expect(result.canPlanScenarios).toBe(false);
    expect(result.metrics).toContainEqual({ value: "Released", label: "thermal evidence" });
  });

  it("uses the same state machine for every city name", () => {
    for (const cityName of ["Boston", "New York City", "Bengaluru", "Houston"]) {
      const result = deriveCityCapabilityPresentation({ cityName, profile: profile(cityName, false), onboarding: contract() });
      expect(result.state).toBe("identity_only");
      expect(result.title).toBe(`${cityName}: define the study area`);
    }
  });
});
