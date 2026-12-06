import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { getCityBenchmarkSuite } from "../lib/api";
import { defaultStudyCityId, defaultStudyCityLabel } from "../lib/study-city";
import { type PersonaModeId } from "../lib/persona-modes";
import { useActivePersonaMode } from "../lib/use-active-persona-mode";
import type { BenchmarkSuiteCase } from "../lib/types";

type PersonaMode = {
  id: PersonaModeId;
  audience: string;
  title: string;
  summary: string;
  bestFor: string;
  promise: string;
  outcome: string;
  startingRoutes: Array<{ label: string; to: "/" | "/cities" | "/scenarios" | "/exports" | "/runs" }>;
  focusPoints: string[];
  accent: "teal" | "blue" | "amber" | "slate" | "green";
};

const personaModes: PersonaMode[] = [
  {
    id: "educator",
    audience: "Educator",
    title: "Teach the city like a living climate diagram",
    summary: "Use the bundled study city as a classroom-ready case study, then move learners from heat signals to bottlenecks to policy tradeoffs.",
    bestFor: "Classrooms, workshops, and public demos",
    promise: "Start with the map, explain the science in plain language, and finish with a compare-and-contrast scenario discussion.",
    outcome: "Learners leave with a clear mental model of why the city overheats and what a plausible response looks like.",
    startingRoutes: [
      { label: "Open overview", to: "/" },
      { label: "Explore cities", to: "/cities" },
      { label: "Review exports", to: "/exports" },
    ],
    focusPoints: [
      "Use spectral outputs as annotated examples, not black-box answers.",
      "Translate each recommendation into a plain-English classroom question.",
      "Export artifacts as lesson handouts and discussion prompts.",
    ],
    accent: "teal",
  },
  {
    id: "student",
    audience: "Student",
    title: "Learn by asking why a place stays hot",
    summary: "Follow a guided path from city overview to scenario testing so each layer answers one simple question at a time.",
    bestFor: "Self-guided study, labs, and project work",
    promise: "Start with observation, then move to interventions and budget tradeoffs without specialist language up front.",
    outcome: "You get a crisp learning path that connects spatial evidence to decisions without jargon overload.",
    startingRoutes: [
      { label: "Start at overview", to: "/" },
      { label: "Inspect a city", to: "/cities" },
      { label: "Try scenarios", to: "/scenarios" },
    ],
    focusPoints: [
      "Look for bottlenecks and low cooling access before touching budgets.",
      "Use scenario readiness labels to learn what the evidence can and cannot support yet.",
      "Compare ranked actions instead of assuming every intervention is equally proven.",
    ],
    accent: "blue",
  },
  {
    id: "planner",
    audience: "City planner",
    title: "Turn a budget into a defensible first-pass action package",
    summary: "Use the scenario engine as a transparent benchmark planner while the city-specific optimizer is still being built.",
    bestFor: "Budget framing, briefings, and early-stage decision support",
    promise: "See ranked interventions, allocation coverage, and the gap to a coarse whole-city benchmark in one place.",
    outcome: "You can defend a first-pass package without pretending the model is more mature than it is.",
    startingRoutes: [
      { label: "Open scenarios", to: "/scenarios" },
      { label: "Inspect city layers", to: "/cities" },
      { label: "Review exports", to: "/exports" },
    ],
    focusPoints: [
      "Treat benchmark-share allocations as planning scaffolds, not procurement-ready estimates.",
      "Use the benchmark gap to explain how far a budget is from a large-scale package.",
      "Check evidence-readiness before presenting a scenario as decision support.",
    ],
    accent: "amber",
  },
  {
    id: "researcher",
    audience: "Researcher",
    title: "Audit provenance, assumptions, and robustness before conclusions",
    summary: "Use the app as a front door into exported artifacts, runtime records, and robustness math.",
    bestFor: "Methods review, reproducibility checks, and evidence tracing",
    promise: "Move quickly from UI summaries to traceable evidence, explicit assumptions, and the current model limits.",
    outcome: "You can inspect what is observed, what is derived, and what is still only an estimate.",
    startingRoutes: [
      { label: "Open overview", to: "/" },
      { label: "Review runs", to: "/runs" },
      { label: "Download artifacts", to: "/exports" },
    ],
    focusPoints: [
      "Use scenario evidence summaries to separate ranking evidence from costable actions.",
      "Inspect artifact exports and runtime history before interpreting a recommendation as stable.",
      "Treat the current scenario engine as a reproducible benchmark layer, not yet a validated optimizer.",
    ],
    accent: "slate",
  },
  {
    id: "community-advocate",
    audience: "Community advocate",
    title: "Translate technical outputs into neighborhood-facing stories",
    summary: "Use readable maps and action cards to talk about fairness, heat burden, and what a budget can realistically do.",
    bestFor: "Public meetings, neighborhood briefings, and coalition work",
    promise: "Start with visible heat traps, connect them to plain-language interventions, and end with shareable exports.",
    outcome: "You leave with a story people can understand, question, and use in a real conversation.",
    startingRoutes: [
      { label: "Browse cities", to: "/cities" },
      { label: "Review scenarios", to: "/scenarios" },
      { label: "Download exports", to: "/exports" },
    ],
    focusPoints: [
      "Prioritize outputs that explain impact and uncertainty together.",
      "Use scenario cards to distinguish 'promising' from 'proven and costed.'",
      "Carry exportable artifacts into meetings without losing the science trail.",
    ],
    accent: "green",
  },
];

function formatCoverage(value: number) {
  return `${Math.round(value * 100)}%`;
}

function formatBudget(value: number) {
  return `$${value.toLocaleString()}`;
}

function ModeSuiteCard({ item }: { item: BenchmarkSuiteCase }) {
  return (
      <article className={`mode-suite-card tone-${item.planningMode}`}>
        <div className="eyebrow">{item.label}</div>
        <h3>{formatBudget(item.budgetUsd)}</h3>
        <p>{item.summary}</p>
      <div className="mode-suite-stats">
        <div>
          <span>Mode</span>
          <strong>{item.planningMode.replaceAll("_", " ")}</strong>
        </div>
        <div>
          <span>Actions</span>
          <strong>{item.actionCount}</strong>
        </div>
        <div>
          <span>Coverage</span>
          <strong>{formatCoverage(item.allocationCoveragePct)}</strong>
        </div>
        <div>
          <span>Confidence</span>
          <strong>{item.confidence == null ? "Not set" : `${Math.round(item.confidence * 100)}%`}</strong>
        </div>
      </div>
      <div className={`truth-badge ${item.exhaustiveAvailable ? "observed" : "estimated"}`}>
        {item.exhaustiveAvailable ? "exhaustive math ready" : "exhaustive math partial"}
      </div>
      <p className="muted">{item.benchmarkLabel}</p>
      <p className="muted">{item.sourceNote}</p>
    </article>
  );
}

export function ModesPage() {
  const { activeModeId, setMode } = useActivePersonaMode();
  const activeMode = personaModes.find((mode) => mode.id === activeModeId) ?? personaModes[0];
  const [benchmarkOpen, setBenchmarkOpen] = useState(false);
  // This is secondary content. Do not fetch it while the entry page is being
  // read; otherwise a non-essential request can trigger the global activity
  // state and an error toast before the user asks for the benchmark suite.
  const benchmarkSuiteQuery = useQuery({ queryKey: ["city-benchmark-suite", defaultStudyCityId], queryFn: () => getCityBenchmarkSuite(defaultStudyCityId), enabled: benchmarkOpen });
  const activeModeNumber = personaModes.findIndex((mode) => mode.id === activeMode.id) + 1;

  return (
    <section className="page-stack modes-page">
      <header className="panel-card modes-intro">
        <div className="modes-intro-copy">
          <div className="eyebrow">Step 1 · Choose your path</div>
          <h1>What brings you here today?</h1>
          <p>
            Pick the goal closest to yours. Your choice changes the guidance and starting point—not the evidence—and you can switch anytime.
          </p>
        </div>
        <div className="modes-trust-note">
          <strong>One evidence base</strong>
          <span>Five guided entry points</span>
        </div>
      </header>

      <section className="panel-card modes-workspace" aria-labelledby="path-picker-heading">
        <div className="modes-picker">
          <div className="modes-picker-heading">
            <div className="eyebrow">Five paths · same evidence</div>
            <h2 id="path-picker-heading">Choose what you need to do.</h2>
          </div>
          <div className="modes-option-list" role="list" aria-label="Available paths">
            {personaModes.map((mode, index) => {
              const isActive = activeModeId === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="listitem"
                  className={`modes-option persona-accent-${mode.accent} ${isActive ? "is-active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setMode(mode.id)}
                >
                  <span className="modes-option-number">{String(index + 1).padStart(2, "0")}</span>
                  <span className="modes-option-copy">
                    <strong>{mode.audience}</strong>
                    <small>{mode.bestFor}</small>
                  </span>
                  <span className="modes-option-arrow" aria-hidden="true">{isActive ? "✓" : "→"}</span>
                </button>
              );
            })}
          </div>
        </div>

        <article className={`modes-selection persona-accent-${activeMode.accent}`} aria-live="polite">
          <div className="modes-selection-meta">
            <span>Path {String(activeModeNumber).padStart(2, "0")}</span>
            <strong>{activeMode.audience}</strong>
            <span className="persona-current-badge">Selected</span>
          </div>
          <h2>{activeMode.title}</h2>
          <p className="modes-selection-summary">{activeMode.summary}</p>
          <div className="modes-selection-value">
            <span>What this path gives you</span>
            <strong>{activeMode.promise}</strong>
          </div>
          <p className="modes-selection-outcome"><strong>Outcome:</strong> {activeMode.outcome}</p>
          <div className="modes-selection-actions">
            <Link to="/cities" className="button-link">Continue to a city <span aria-hidden="true">→</span></Link>
            <details className="persona-more-options">
              <summary>More starting points and guidance</summary>
              <div className="persona-actions">
                {activeMode.startingRoutes.map((route) => (
                  <Link key={`${activeMode.id}-${route.to}`} to={route.to} className="button-link secondary">{route.label}</Link>
                ))}
              </div>
              <ul className="bullet-list">
                {activeMode.focusPoints.map((point) => <li key={point}>{point}</li>)}
              </ul>
            </details>
          </div>
        </article>
      </section>

      <div className="modes-method-strip" aria-label="How every path works">
        <span><strong>1 · Observe</strong> Read the map and evidence.</span>
        <span><strong>2 · Plan</strong> Test actions and tradeoffs.</span>
        <span><strong>3 · Prove</strong> Trace assumptions and exports.</span>
      </div>

      <details className="panel-card premium-section-card" onToggle={(event) => setBenchmarkOpen(event.currentTarget.open)}>
        <summary className="premium-summary">Benchmark suite across canonical budgets ({benchmarkSuiteQuery.data?.cityName ?? defaultStudyCityLabel})</summary>
        <div className="premium-details-stack">
          <p className="muted">
            {benchmarkSuiteQuery.data?.headline ?? "Canonical budgets keep planner behavior easy to inspect across study tiers."}
          </p>
          <div className="mode-suite-grid">
            {benchmarkSuiteQuery.data?.cases.map((item) => (
              <ModeSuiteCard key={item.id} item={item} />
            )) ?? (
              <div className="panel-card nested-card premium-mode-empty">
                <p className="muted">Loading benchmark suite...</p>
              </div>
            )}
          </div>
        </div>
      </details>
    </section>
  );
}
