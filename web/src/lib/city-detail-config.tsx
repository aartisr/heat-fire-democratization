import type { ReactNode } from "react";

import type { SectionCard } from "../components/city-detail-section-grid";
import type { CityIntelligenceOverviewProps, HeroAction } from "../components/city-intelligence-overview";
import { deriveCityCapabilityPresentation } from "./city-capability-presentation";
import type { CityDataRegistration, CityExperience, CityLiveThermalAdapter, CityMapData, CityOnboardingContract, CityProfile, CitySpectral, PlanningReadiness, RobustnessLab, RunRecord, ScenarioRecord, TrustAudit } from "./types";

type CityDetailConfigInput = {
  cityId: string;
  cityName: string;
  cityProfile: CityProfile | undefined;
  cityExperience: CityExperience | undefined;
  cityOnboarding: CityOnboardingContract | undefined;
  cityMap: CityMapData | undefined;
  liveThermalAdapter: CityLiveThermalAdapter | undefined;
  citySpectral: CitySpectral | undefined;
  cityReadiness: PlanningReadiness | undefined;
  robustness: RobustnessLab | undefined;
  trustAudit: TrustAudit | undefined;
  scenarios: ScenarioRecord[] | undefined;
  runs: RunRecord[] | undefined;
  mapStats: {
    heatZones: number;
    accessZones: number;
    highHeatZones: number;
    highAccessZones: number;
  } | null;
  studyGuideAction?: ReactNode;
};

function arrayOrEmpty<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : [];
}

function recommendedBudget(highPriorityCount: number) {
  if (highPriorityCount >= 20) return 500000;
  if (highPriorityCount >= 8) return 250000;
  return 100000;
}

function formatCadence(refreshIntervalSec: number | null | undefined) {
  const seconds = refreshIntervalSec ?? 900;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${seconds}s (${minutes} minute${minutes === 1 ? "" : "s"})`;
}

function formatOverviewTimestamp(value: string | null | undefined) {
  if (!value) {
    return "not yet available";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}

export function buildScenarioSearch(cityId: string, budgetUsd: number) {
  return {
    cityId,
    budgetUsd,
    focus: undefined,
    sourceLayer: undefined,
    selectedLabel: undefined,
  };
}

export function buildCityDetailViewConfig(input: CityDetailConfigInput) {
  const {
    cityId,
    cityName,
    cityProfile,
    cityExperience,
    cityOnboarding,
    cityMap,
    liveThermalAdapter,
    citySpectral,
    cityReadiness,
    robustness,
    trustAudit,
    scenarios,
    runs,
    mapStats,
  } = input;

  const thermalSources = arrayOrEmpty(cityMap?.thermalSources);
  const availablePackageIds = arrayOrEmpty(cityExperience?.availablePackageIds);
  const studyCards = arrayOrEmpty(cityExperience?.studyCards);
  const readinessChecks = arrayOrEmpty(cityReadiness?.checks);
  const thermalSourceNames = thermalSources.map((source) => source.id.toUpperCase()).join(" and ");
  // Cooling-access constraint is a separate decision lens, not a comparable Cheeger score.
  const highPriorityCount = mapStats?.highHeatZones ?? 0;
  const suggestedBudget = recommendedBudget(highPriorityCount);
  const scenarioSearch = buildScenarioSearch(cityId, suggestedBudget);
  const presentation = deriveCityCapabilityPresentation({
    cityName,
    profile: cityProfile,
    onboarding: cityOnboarding,
    experience: cityExperience,
    spectral: citySpectral,
    scenarios,
    runs,
  });
  const liveAdapter = cityMap?.liveThermalAdapter ?? liveThermalAdapter;
  const liveCue = liveAdapter?.autoRefreshAvailable
    ? {
        tone: liveAdapter.usingBackupData ? "backup" as const : liveAdapter.autoRefreshEnabled && liveAdapter.latestSceneCapturedAt ? "live" as const : "ready" as const,
        badge: liveAdapter.usingBackupData
          ? "LIVE: CACHED FALLBACK"
          : liveAdapter.autoRefreshEnabled && liveAdapter.latestSceneCapturedAt
            ? "LIVE: ON"
            : "LIVE: READY",
        summary: liveAdapter.usingBackupData
          ? "Cached fallback active"
          : liveAdapter.autoRefreshEnabled && liveAdapter.latestSceneCapturedAt
            ? "Live is working"
            : "Live refresh ready",
        detail: liveAdapter.usingBackupData
          ? "The atlas is serving cached city-ready thermal data until live refresh becomes reachable again."
          : liveAdapter.latestSceneCapturedAt
            ? `${liveAdapter.latestSourceLabel ?? "Latest scene"} observed ${formatOverviewTimestamp(liveAdapter.latestSceneCapturedAt)}.`
            : "The live bridge is configured and waiting for the next mapped scene.",
        refreshed: liveAdapter.lastUpdated
          ? `Last refreshed ${formatOverviewTimestamp(liveAdapter.lastUpdated)}`
          : "Last refreshed not yet available",
        cadence: `Refresh cadence: ${formatCadence(liveAdapter.refreshIntervalSec)}`,
      }
    : null;
  const pageNarrative = presentation.hasReleasedEvidence && thermalSources.length
    ? `${cityMap?.narrative ?? presentation.narrative} Compare ${thermalSourceNames} with the derived spectral layer, then inspect the stated assumptions and caveats before moving into scenarios.`
    : presentation.narrative;

  const storyJourney = {
    title: "City decision storyline",
    subtitle: cityExperience?.bundled
      ? "Keep the city page reusable: evidence, readiness, scenarios, and execution stay in one consistent flow."
      : "Keep the city page reusable: boundary registration, evidence, readiness, and execution stay in one consistent flow.",
    items: [
      { label: "Observe", detail: "Inspect heat, cooling, and bottleneck structure in the city atlas." },
      { label: "Assess", detail: "Review readiness, trust audit, and robustness for evidence integrity." },
      { label: "Plan", detail: "Bridge into scenarios with city-aware defaults and transparent assumptions." },
      { label: "Operationalize", detail: "Queue runs and export artifacts while retaining a traceable record." },
    ],
  };

  const journeyCards: CityIntelligenceOverviewProps["journeyCards"] = [
    {
      eyebrow: "1. Observe",
      title: presentation.hasReleasedEvidence ? "Start with the evidence map" : presentation.hasBoundary ? "Start with the verified boundary" : "Start with study-area readiness",
      description: presentation.atlasSummary,
    },
    {
      eyebrow: "2. Understand",
      title: "Read the evidence in plain language",
      description: "Keep observed, derived, and estimated layers close to the visuals so people can trust what they are seeing.",
    },
    {
      eyebrow: "3. Act",
      title: presentation.canPlanScenarios ? "Move into scenarios naturally" : "Keep planning claims gated",
      description: presentation.canPlanScenarios
        ? `Use the carried-over city context to test a realistic starting budget of about $${suggestedBudget.toLocaleString()}.`
        : "City-specific scenarios unlock only after the action-readiness and evidence release gates pass.",
    },
  ];

  const heroActions: HeroAction[] = presentation.canPlanScenarios
    ? [{ label: "Try a budget scenario", to: "/scenarios", search: scenarioSearch, className: "button-link secondary" }]
    : [];

  const overview: CityIntelligenceOverviewProps = {
    eyebrow: presentation.eyebrow,
    title: presentation.title,
    narrative: pageNarrative,
    heroActions,
    heroMetrics: presentation.metrics,
    atlasActionLabel: presentation.atlasActionLabel,
    liveCue,
    journeyCards,
    whyTitle: "Why this page matters",
    whyBody: cityExperience?.bundled
      ? `${cityName} is ready for immediate study in this workspace, so people can move from map interpretation to planning without a separate onboarding step.`
      : `${cityName} already has a city profile and onboarding path, so this page can still guide people before full local overlays are registered.`,
    whyCards: [
      {
        title: "What people should do first",
        body: "Start with the map, then move to the guided study flow and scenarios once the hot spots make sense.",
      },
      {
        title: "What this page should answer",
        body: "Where the city is stressed, what evidence backs that claim, and what the next planning move should be.",
      },
    ],
    nextTitle: "Natural next step",
    nextBody: cityExperience?.bundled
      ? "The natural next step is to convert the mapped hot spots into a budget test and compare which interventions the current evidence can support."
      : "The natural next step is to complete local data registration so the page can evolve into a full local analysis workspace.",
    nextCards: [
      {
        title: "Suggested starting budget",
        body: `$${suggestedBudget.toLocaleString()}`,
      },
      {
        title: "Reason",
        body: "The current overlay counts suggest a scale that is meaningful enough to compare options without overwhelming first-time users.",
      },
    ],
    nextAction: presentation.canPlanScenarios ? { label: "Test the city in scenarios", to: "/scenarios", search: scenarioSearch, className: "button-link" } : null,
  };

  const evidenceCards: SectionCard[] = cityMap?.truthMode ? [
    {
      title: "Truth mode summary",
      tone: cityMap.truthMode.interpretationStatus,
      body: cityMap.truthMode.headline,
      children: <p className="muted">{cityMap.truthMode.methodology}</p>,
    },
    {
      eyebrow: "Do not overclaim",
      title: "Current limitations",
      body: cityMap.truthMode.caution,
      children: (
        <>
          {arrayOrEmpty(cityMap.truthMode.notes).map((note) => (
            <p key={note} className="muted">{note}</p>
          ))}
        </>
      ),
    },
  ] : [];

  const snapshotCards: SectionCard[] = [
    {
      title: "City snapshot",
      body: cityProfile?.description ?? "City metadata not found.",
      children: (
        <div className="metric-list">
          <div><span>Population</span><strong>{cityProfile?.population ?? "-"}</strong></div>
          <div><span>Baseline heat</span><strong>{cityProfile?.baselineTempC != null ? `${cityProfile.baselineTempC.toFixed(1)}°C` : "-"}</strong></div>
          <div><span>Canopy coverage</span><strong>{cityProfile?.canopyCoverage ?? "-"}</strong></div>
          <div><span>Study boundary</span><strong>{presentation.hasBoundary ? "Verified" : "Needed"}</strong></div>
          <div><span>Local evidence</span><strong>{presentation.hasReleasedEvidence ? "Released" : presentation.state === "candidate_review" ? "In review" : "Not released"}</strong></div>
          <div><span>Planning scenarios</span><strong>{presentation.canPlanScenarios ? "Available" : "Not available"}</strong></div>
          <div><span>Reliability demo</span><strong>{robustness?.reliabilityIntervention != null ? robustness.reliabilityIntervention.toFixed(2) : "-"}</strong></div>
        </div>
      ),
    },
    {
      title: "Available actions",
      body: presentation.canPlanScenarios
        ? `Scenarios: ${scenarios?.length ?? 0}, Runs: ${runs?.length ?? 0}`
        : presentation.hasBoundary
          ? "View the verified study area and continue evidence review. City-specific planning stays gated until release."
          : "Complete study-area onboarding before opening city-specific evidence or planning tools.",
    },
  ];

  const readinessCards: SectionCard[] = readinessChecks.map((check) => ({
    eyebrow: check.status,
    title: check.label,
    body: check.detail,
  }));
  if (!readinessCards.length) {
    readinessCards.push({ title: "Readiness checks unavailable", body: "The city record loaded, but this response did not include readiness checks. Retry after the API contract is current." });
  }

  const workflowCards: SectionCard[] = [
    ...(cityExperience?.spectralAvailable
      ? [{
          eyebrow: "Overlay dashboard",
          title: "Loaded overlay counts",
          body: mapStats
            ? `${mapStats.heatZones} bottleneck polygons and ${mapStats.accessZones} cooling-access cells are loaded from the workspace data. ${mapStats.highHeatZones} bottlenecks have high derived priority; cooling-access constraints are independently ranked and never silently combined with Cheeger priority.`
            : "Loading overlay counts...",
        }]
      : []),
    ...(studyCards.map((card) => ({
      eyebrow: card.eyebrow,
      title: card.title,
      body: card.description,
    }))),
  ];

  const robustnessCards: SectionCard[] = [
    {
      title: "Lambda2 improvement",
      body: robustness?.lambda2Intervention != null && robustness?.lambda2Baseline != null ? (robustness.lambda2Intervention - robustness.lambda2Baseline).toFixed(3) : "-",
    },
    {
      title: "Reliability improvement",
      body: robustness?.reliabilityIntervention != null && robustness?.reliabilityBaseline != null ? (robustness.reliabilityIntervention - robustness.reliabilityBaseline).toFixed(3) : "-",
    },
    {
      title: "Conductance improvement",
      body: robustness?.phiBaseline != null && robustness?.phiIntervention != null ? (robustness.phiBaseline - robustness.phiIntervention).toFixed(3) : "-",
    },
  ];

  const trustCards: SectionCard[] = trustAudit ? [
    {
      eyebrow: "Protocol",
      title: "Benchmark protocol",
      body: trustAudit.summary,
      children: (
        <>
          {arrayOrEmpty(trustAudit.benchmarkProtocol).map((step) => (
            <p key={step.id} className="muted">
              <strong>{step.title}:</strong> {step.detail}
            </p>
          ))}
        </>
      ),
    },
    {
      eyebrow: "Manifest",
      title: "Reproducibility manifest",
      body: `Generated ${formatOverviewTimestamp(trustAudit.generatedAt)}. ${arrayOrEmpty(trustAudit.reproducibilityManifest).length} file(s) are listed for reproducibility review.`,
      children: (
        <>
          {arrayOrEmpty(trustAudit.reproducibilityManifest).slice(0, 6).map((entry) => (
            <p key={`${entry.label}-${entry.path}`} className="muted">
              <strong>{entry.label}:</strong> {entry.exists ? "present" : "missing"} {entry.sizeBytes != null ? `(${entry.sizeBytes.toLocaleString()} bytes)` : ""} {entry.sha256 ? `sha256 ${entry.sha256.slice(0, 12)}…` : ""}
            </p>
          ))}
        </>
      ),
    },
    {
      eyebrow: "Provenance",
      title: "Data provenance audit",
      body: "This section keeps observed, derived, and still-partial layers separate so the recommendation trail stays defensible.",
      children: (
        <>
          {arrayOrEmpty(trustAudit.provenanceAudit).map((step) => (
            <p key={step.id} className="muted">
              <strong>{step.title}:</strong> {step.detail}
            </p>
          ))}
          {arrayOrEmpty(trustAudit.notes).map((note) => (
            <p key={note} className="muted">{note}</p>
          ))}
        </>
      ),
    },
  ] : [];

  return {
    presentation,
    suggestedBudget,
    scenarioSearch,
    overview,
    storyJourney,
    sections: {
      evidenceCards,
      snapshotCards,
      readinessCards,
      workflowCards,
      robustnessCards,
      trustCards,
    },
  };
}

export function buildRegistrationStatusCards(registration: CityDataRegistration | undefined): SectionCard[] {
  if (!registration) {
    return [];
  }

  return [
    {
      eyebrow: "Verified paths",
      title: "Registered path checks",
      children: (
        <>
          {Object.entries(registration.verifiedPaths).map(([key, verified]) => (
            <p key={key} className="muted">{key}: {verified ? "verified" : "not found"}</p>
          ))}
        </>
      ),
    },
    {
      eyebrow: "Local artifact area",
      title: "Registered local data",
      children: (
        <>
          {registration.thermalInputsPath ? <p className="muted">Thermal inputs: {registration.thermalInputsPath}</p> : null}
          {registration.artifactBundlePath ? <p className="muted">Artifact bundle: {registration.artifactBundlePath}</p> : null}
          {registration.bottleneckOverlayPath ? <p className="muted">Bottleneck overlay: {registration.bottleneckOverlayPath}</p> : null}
          {registration.coolingOverlayPath ? <p className="muted">Cooling overlay: {registration.coolingOverlayPath}</p> : null}
          {!registration.thermalInputsPath && !registration.artifactBundlePath && !registration.bottleneckOverlayPath && !registration.coolingOverlayPath ? (
            <p className="muted">No local data paths have been registered yet.</p>
          ) : null}
        </>
      ),
    },
  ];
}
