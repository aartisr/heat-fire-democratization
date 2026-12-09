import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";

import type { CitySpectral } from "../lib/types";
import type { CityCapabilityPresentation } from "../lib/city-capability-presentation";
import { captureAnalyticsEvent } from "../lib/analytics";

type GuidedStep = {
  id: "context" | "signal" | "next";
  label: string;
  title: string;
  summary: string;
  meaning: string;
  limitation: string;
};

type CityGuidedEvidenceBriefProps = {
  cityName: string;
  presentation: CityCapabilityPresentation;
  readinessLabel?: string;
  spectral: CitySpectral | undefined;
  scenarioSearch: {
    cityId: string;
    budgetUsd: number;
    focus: undefined;
    sourceLayer: undefined;
    selectedLabel: undefined;
  };
  onOpenAtlas: () => void;
};

function buildSteps(cityName: string, presentation: CityCapabilityPresentation, readinessLabel: string | undefined, spectral: CitySpectral | undefined): GuidedStep[] {
  const hasStudySignal = presentation.hasReleasedEvidence && Boolean(spectral);
  const unavailableEvidenceDescription = presentation.hasBoundary
    ? `${cityName} has a verified study boundary${presentation.state === "candidate_review" ? " and candidate evidence under review" : ""}. The boundary can orient the study, but it is not presented as a local heat finding.`
    : `${cityName} does not yet have a verified study boundary. Local heat findings remain unavailable until the shared onboarding gates pass.`;
  const unavailableEvidenceMeaning = presentation.hasBoundary
    ? `Open the boundary map for orientation and inspect the readiness conditions${readinessLabel ? ` (${readinessLabel})` : ""}.`
    : "Register the governing study area and documented local inputs before drawing a city conclusion.";
  const priorityCount = spectral?.cheegerFeatureCount ?? 0;
  const coolingCount = spectral?.coolingZoneCount ?? 0;

  return [
    {
      id: "context",
      label: "1. Context",
      title: hasStudySignal ? `What evidence is available for ${cityName}?` : `What is needed to study ${cityName}?`,
      summary: hasStudySignal
        ? `${cityName} has a bundled study package with ${priorityCount} derived priority area${priorityCount === 1 ? "" : "s"} and ${coolingCount} cooling-access area${coolingCount === 1 ? "" : "s"} available for inspection.`
        : unavailableEvidenceDescription,
      meaning: hasStudySignal
        ? "You can inspect the study layers, their source context, and their stated assumptions."
        : unavailableEvidenceMeaning,
      limitation: hasStudySignal
        ? "A bundled study is bounded by its sources, dates, resolution, and methods. It is not a real-time citywide temperature forecast."
        : "A city name, boundary, or starter configuration is not local heat evidence.",
    },
    {
      id: "signal",
      label: "2. Signal",
      title: hasStudySignal ? "What does the current study indicate?" : "How will a future city signal be explained?",
      summary: hasStudySignal
        ? spectral?.summary ?? "The available study signal is loading."
        : "When supported inputs are available, the city brief will distinguish observed inputs, derived analysis, and planning assumptions before presenting an area for inspection.",
      meaning: hasStudySignal
        ? "Higher-priority areas are prompts for closer local investigation. Cooling-access constraints are a separate decision lens and should not be silently combined with a bottleneck score."
        : "The same evidence rules will apply to this city: source, method, scale, and limitation must be visible with every important claim.",
      limitation: "A derived priority is not a diagnosis of harm, a temperature measurement, or an automatic policy recommendation.",
    },
    {
      id: "next",
      label: "3. Next step",
      title: hasStudySignal ? "What is a responsible next step?" : "What should happen before planning?",
      summary: hasStudySignal
        ? "Open the Atlas to inspect an area and its evidence context. Only then decide whether a transparent what-if scenario is useful."
        : "Complete local data readiness first. Scenario work should be explicit about whether it uses local evidence, a benchmark, or a teaching assumption.",
      meaning: hasStudySignal
        ? "Use the map to form a question, then use scenarios to compare stated assumptions—not to claim a predicted local outcome."
        : "A clear readiness path is more useful and more trustworthy than a simulated city conclusion.",
      limitation: "Planning outputs remain bounded decision aids; they do not substitute for local validation, engineering review, or community knowledge.",
    },
  ];
}

export function CityGuidedEvidenceBrief({ cityName, presentation, readinessLabel, spectral, scenarioSearch, onOpenAtlas }: CityGuidedEvidenceBriefProps) {
  const steps = buildSteps(cityName, presentation, readinessLabel, spectral);
  const [activeId, setActiveId] = useState<GuidedStep["id"]>("context");
  const activeStep = steps.find((step) => step.id === activeId) ?? steps[0];
  const activeIndex = steps.findIndex((step) => step.id === activeStep.id);
  const hasStudySignal = presentation.hasReleasedEvidence && Boolean(spectral);

  useEffect(() => {
    captureAnalyticsEvent("city_guided_brief_step_viewed", { step: activeId });
  }, [activeId]);

  return (
    <article className="panel-card city-guided-brief" aria-labelledby="city-guided-brief-title">
      <div className="city-guided-brief-heading">
        <div>
          <div className="eyebrow">Guided city brief</div>
          <h2 id="city-guided-brief-title">{presentation.hasReleasedEvidence ? "Start with the evidence." : presentation.hasBoundary ? "Start with what is verified." : "Start with the study area."}</h2>
        </div>
        <span className="city-guided-brief-progress">Step {activeIndex + 1} of {steps.length}</span>
      </div>

      <div className="city-guided-brief-steps" aria-label="Guided city brief steps">
        {steps.map((step) => (
          <button
            key={step.id}
            type="button"
            className={step.id === activeStep.id ? "active" : undefined}
            aria-pressed={step.id === activeStep.id}
            onClick={() => setActiveId(step.id)}
          >
            {step.label}
          </button>
        ))}
      </div>

      <section className="city-guided-brief-answer" aria-live="polite">
        <div>
          <span className="eyebrow">{activeStep.label}</span>
          <h3>{activeStep.title}</h3>
          <p>{activeStep.summary}</p>
        </div>
        <details className="city-guided-brief-context">
          <summary>Meaning and important limit</summary>
          <dl>
            <div>
              <dt>What this means</dt>
              <dd>{activeStep.meaning}</dd>
            </div>
            <div>
              <dt>Important limit</dt>
              <dd>{activeStep.limitation}</dd>
            </div>
          </dl>
        </details>
      </section>

      <div className="quick-links city-guided-brief-actions">
        {activeId !== "next" ? (
          <button type="button" className="button-link secondary" onClick={() => setActiveId(steps[activeIndex + 1]?.id ?? "next")}>
            Continue reading
          </button>
        ) : null}
        {presentation.canOpenAtlas ? <button type="button" className="button-link" onClick={onOpenAtlas}>{presentation.atlasActionLabel ?? "Open the Atlas"}</button> : null}
        {presentation.canPlanScenarios ? <Link to="/scenarios" search={scenarioSearch} className="button-link secondary">Open what-if scenarios</Link> : null}
      </div>
    </article>
  );
}
