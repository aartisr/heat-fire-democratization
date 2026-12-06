import { describe, expect, it } from "vitest";

import {
  DEFAULT_CADRE_MEMBERS,
  contributionDraftError,
  exportCadreMembersJson,
  exportCadreMembersMarkdown,
  generateCivicPetitionMarkdown,
  loadCadreMembers,
  toContributionMarkdown,
} from "./contribution-network";

describe("contribution network", () => {
  const input = {
    claim: "shade_gap" as const,
    publicPlace: "Main & First",
    observedAt: "August afternoon",
    observation: "The public bus stop has no shade.",
    uncertainty: "Tree coverage may change seasonally.",
    requestedStep: "A shade audit",
  };

  it("rejects a residential street address from an observation draft", () => {
    expect(contributionDraftError({ ...input, publicPlace: "123 Example Street" })).toContain("street address");
  });

  it("creates a bounded request rather than a conclusion", () => {
    expect(contributionDraftError(input)).toBeNull();
    expect(toContributionMarkdown(input)).toContain("request to investigate");
  });

  it("loads the pre-seeded research-grade-class cadre members including founding pedagogical pillars", () => {
    const cadre = loadCadreMembers();
    expect(cadre.length).toBeGreaterThanOrEqual(8);
    const shukla = cadre.find((m) => m.name.includes("Shukla"));
    expect(shukla).toBeDefined();
    expect(shukla?.isFounding).toBe(true);
    expect(shukla?.roleCategory).toBe("founding");

    const parents = cadre.find((m) => m.name.includes("Subasri"));
    expect(parents).toBeDefined();
    expect(parents?.isFounding).toBe(true);

    const sengupta = cadre.find((m) => m.name.includes("Sen-Gupta"));
    expect(sengupta).toBeDefined();
    expect(sengupta?.roleCategory).toBe("academic-math");
  });

  it("serializes cadre members into transparent JSON and markdown rosters", () => {
    const jsonStr = exportCadreMembersJson(DEFAULT_CADRE_MEMBERS);
    const parsed = JSON.parse(jsonStr);
    expect(parsed.schemaVersion).toBe("2.0.0");
    expect(parsed.cadreCount).toBe(DEFAULT_CADRE_MEMBERS.length);
    expect(parsed.cadreRoster[0].name).toBe(DEFAULT_CADRE_MEMBERS[0].name);

    const md = exportCadreMembersMarkdown(DEFAULT_CADRE_MEMBERS);
    expect(md).toContain("Cadre of Mentors & Contributors");
    expect(md).toContain("Mrs. Siddhi Shukla");
    expect(md).toContain("Subasri Dorairaj & Ramanjanappa Ravikumar");
  });

  it("generates a formal civic evidence petition for city councils", () => {
    const petition = generateCivicPetitionMarkdown({
      neighborhood: "Dorchester",
      city: "Boston, MA",
      publicIntersection: "Dorchester Ave & Park St",
      claimLabel: "Dangerous bus shelter heat exposure",
      observedTempC: 43.5,
      affectedGroups: "Senior transit riders and commuters",
      proposedRemedy: "Immediate reflective shade sail installation and street tree pit",
    });

    expect(petition).toContain("CIVIC PETITION & FORMAL EVIDENCE BRIEF");
    expect(petition).toContain("Dorchester Ave & Park St");
    expect(petition).toContain("43.5°C");
    expect(petition).toContain("Landsat 8/9 Thermal Infrared Sensors (TIRS)");
    expect(petition).toContain("Urban Heat Democratization Research Leadership Network");
  });
});

