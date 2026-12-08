import { describe, expect, it } from "vitest";

import { isExpectedQueryCancellation, mutationWantsErrorToast, queryFailureCause, querySurfaceLabel } from "./feedback";

describe("query feedback", () => {
  it("names the evidence surface from its query contract", () => {
    expect(querySurfaceLabel(["scenario-preview", "new-york-city", 350000])).toBe("Planning preview");
    expect(querySurfaceLabel(["city-map", "boston"])).toBe("Spatial comparison map");
    expect(querySurfaceLabel(["unknown-source"])).toBe("Supporting evidence");
  });

  it("does not classify deliberate request cancellation as evidence failure", () => {
    expect(isExpectedQueryCancellation(new DOMException("Request cancelled", "AbortError"))).toBe(true);
    expect(isExpectedQueryCancellation(new Error("Request failed with status 500"))).toBe(false);
  });

  it("reports a precise failure cause without exposing response bodies", () => {
    expect(queryFailureCause(new Error("Request timed out after 8 seconds: /v1/cities"))).toBe("The request timed out.");
    expect(queryFailureCause(new Error("Failed to fetch"))).toBe("The API could not be reached.");
    expect(queryFailureCause(new Error("Request failed with status 503"))).toBe("The API returned status 503.");
  });

  it("keeps errors contextual unless a user action explicitly opts into a toast", () => {
    expect(mutationWantsErrorToast(undefined)).toBe(false);
    expect(mutationWantsErrorToast({ silent: false })).toBe(false);
    expect(mutationWantsErrorToast({ notifyOnError: true })).toBe(true);
  });
});
