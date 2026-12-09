import type { CityExperience, CityOnboardingContract, CityProfile, CitySpectral, RunRecord, ScenarioRecord } from "./types";

export type CityPresentationState = "released" | "scoped_review" | "thermal_ready" | "candidate_review" | "boundary_ready" | "identity_only";

export type CityCapabilityPresentation = {
  contractVersion: 1;
  state: CityPresentationState;
  hasBoundary: boolean;
  hasReleasedEvidence: boolean;
  canOpenAtlas: boolean;
  canPlanScenarios: boolean;
  eyebrow: string;
  title: string;
  narrative: string;
  atlasActionLabel: string | null;
  atlasTitle: string;
  atlasSummary: string;
  atlasReadyTitle: string;
  atlasReadyBody: string;
  emptyAtlasMessage: string;
  metrics: Array<{ value: string; label: string }>;
};

type Input = {
  cityName: string;
  profile?: CityProfile;
  onboarding?: CityOnboardingContract;
  experience?: CityExperience;
  spectral?: CitySpectral;
  scenarios?: ScenarioRecord[];
  runs?: RunRecord[];
};

/**
 * The city capability presentation contract is the only place where verified
 * backend capabilities become city-page claims and actions. Components must
 * consume this result instead of inferring readiness from zero counts, a city
 * name, or the presence of an incomplete candidate.
 */
export function deriveCityCapabilityPresentation(input: Input): CityCapabilityPresentation {
  const { cityName, profile, onboarding, experience, spectral, scenarios, runs } = input;
  const capabilities = onboarding?.capabilities;
  const hasBoundary = capabilities?.boundary ?? profile?.boundaryAvailable ?? false;
  const hasReleasedEvidence = Boolean(
    onboarding
      ? capabilities?.spectral || capabilities?.thermal
      : experience?.bundled && spectral,
  );
  const scopedReview = hasReleasedEvidence && onboarding?.evidenceScope === "coverage_constrained_review";
  const hasCandidate = !hasReleasedEvidence && Boolean(onboarding?.candidateEvidence.length);
  const thermalOnly = Boolean(hasReleasedEvidence && onboarding && !onboarding.ready && capabilities?.thermal && !capabilities?.spectral);
  const canPlanScenarios = Boolean(onboarding?.ready && capabilities?.actionReadiness && hasReleasedEvidence);
  const state: CityPresentationState = scopedReview
    ? "scoped_review"
    : hasReleasedEvidence
      ? thermalOnly ? "thermal_ready" : "released"
      : hasCandidate
        ? "candidate_review"
        : hasBoundary
          ? "boundary_ready"
          : "identity_only";

  if (state === "released" || state === "scoped_review" || state === "thermal_ready") {
    if (state === "thermal_ready") {
      return {
        contractVersion: 1, state, hasBoundary, hasReleasedEvidence, canOpenAtlas: true, canPlanScenarios: false,
        eyebrow: "Released thermal evidence",
        title: `${cityName}: observed surface heat you can inspect`,
        narrative: "Explore the reviewed thermal observation with its coverage and limitations. Priority analysis and scenarios remain unavailable until their separate evidence gates pass.",
        atlasActionLabel: "Explore thermal evidence",
        atlasTitle: `Where was surface heat observed in ${cityName}?`,
        atlasSummary: "Inspect the released land-surface-temperature observation without treating it as air temperature, exposure, or a citywide priority ranking.",
        atlasReadyTitle: "Start with the observed thermal surface.",
        atlasReadyBody: "Inspect coverage and source context; unavailable pixels remain unavailable.",
        emptyAtlasMessage: "Released thermal evidence is temporarily unavailable. Retry without losing this page.",
        metrics: [
          { value: "Verified", label: "study boundary" },
          { value: "Released", label: "thermal evidence" },
          { value: "Not released", label: "priority analysis" },
          { value: "Not available", label: "city-specific scenarios" },
        ],
      };
    }
    const qualifier = state === "scoped_review" ? "validated evidence for scoped review" : "heat evidence you can use";
    return {
      contractVersion: 1,
      state,
      hasBoundary,
      hasReleasedEvidence,
      canOpenAtlas: true,
      canPlanScenarios,
      eyebrow: state === "scoped_review" ? "Validated review city" : "Bundled city intelligence page",
      title: `${cityName}: ${qualifier}`,
      narrative: state === "scoped_review"
        ? "Inspect the validated coverage, sources, and limits before using the evidence for a local planning question."
        : "Inspect released local evidence, understand its limits, and move into planning only where the readiness contract permits it.",
      atlasActionLabel: "Explore released evidence",
      atlasTitle: `Where should ${cityName} look closer?`,
      atlasSummary: "Inspect released heat and cooling-access layers with their source context and stated limits.",
      atlasReadyTitle: "Start with the highlighted areas.",
      atlasReadyBody: "Choose a released layer, inspect one area, then decide whether a scenario is worth exploring.",
      emptyAtlasMessage: "Released map layers are temporarily unavailable. Retry the atlas without losing this page.",
      metrics: [
        { value: String(experience?.availablePackageIds.length ?? 0), label: "released study packages" },
        { value: String(spectral?.cheegerFeatureCount ?? 0), label: "priority heat areas" },
        { value: String(spectral?.coolingZoneCount ?? 0), label: "cooling-access gaps" },
        { value: String((scenarios?.length ?? 0) + (runs?.length ?? 0)), label: "saved planning records" },
      ],
    };
  }

  if (state === "candidate_review" || state === "boundary_ready") {
    const candidateReview = state === "candidate_review";
    return {
      contractVersion: 1,
      state,
      hasBoundary,
      hasReleasedEvidence: false,
      canOpenAtlas: true,
      canPlanScenarios: false,
      eyebrow: "Verified study area",
      title: `${cityName}: study boundary ready`,
      narrative: candidateReview
        ? "Explore the verified study area while candidate evidence completes review. Candidate data is not presented as released heat evidence."
        : "Explore the verified study area while local heat evidence is prepared and reviewed.",
      atlasActionLabel: "View verified study area",
      atlasTitle: `What area does the ${cityName} study cover?`,
      atlasSummary: `Use the verified ${cityName} boundary for orientation. Heat, cooling-access, and priority findings remain unavailable until their evidence gates pass.`,
      atlasReadyTitle: "Verified boundary shown.",
      atlasReadyBody: candidateReview
        ? "Candidate evidence remains under review and is intentionally not drawn as a released finding."
        : "This map orients the study only; it does not make a local heat claim.",
      emptyAtlasMessage: "The verified boundary could not be displayed. Retry the map; no evidence state will be changed.",
      metrics: [
        { value: "Verified", label: "study boundary" },
        { value: candidateReview ? "In review" : "Not released", label: "local heat evidence" },
        { value: "Not released", label: "priority analysis" },
        { value: "Not available", label: "city-specific scenarios" },
      ],
    };
  }

  return {
    contractVersion: 1,
    state,
    hasBoundary: false,
    hasReleasedEvidence: false,
    canOpenAtlas: false,
    canPlanScenarios: false,
    eyebrow: "City onboarding workspace",
    title: `${cityName}: define the study area`,
    narrative: "Register and verify the governing study boundary before adding local heat evidence or planning outputs.",
    atlasActionLabel: null,
    atlasTitle: `Prepare the ${cityName} study area`,
    atlasSummary: "A verified boundary is required before a city map can be shown.",
    atlasReadyTitle: "Study area not registered.",
    atlasReadyBody: "Complete boundary onboarding before opening the atlas.",
    emptyAtlasMessage: "Map data is not available because the study boundary has not been verified.",
    metrics: [
      { value: "Needed", label: "verified boundary" },
      { value: "Not released", label: "local heat evidence" },
      { value: "Not released", label: "priority analysis" },
      { value: "Not available", label: "city-specific scenarios" },
    ],
  };
}
