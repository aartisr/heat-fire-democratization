import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { getCityOnboardingContract } from "../lib/api";
import type { CityOnboardingCheck } from "../lib/types";

const STEP_COPY: Record<string, { title: string; description: string }> = {
  "city-profile": { title: "City identity", description: "Canonical name, identifier, and coordinate reference system." },
  "geographic-envelope": { title: "Geographic envelope", description: "The declared geographic extent is valid and usable." },
  "jurisdiction-scope": { title: "Legal study scope", description: "The boundary is tied to one explicit legal or administrative geography." },
  boundary: { title: "Municipal boundary", description: "An authoritative city boundary is present and ready for orientation and clipping." },
  "evidence-package": { title: "Evidence package", description: "Registered inputs and artifacts pass the package contract." },
  "spectral-triad": { title: "Spectral triad", description: "Boundary, bottleneck, and cooling-access artifacts are present." },
  "action-readiness": { title: "Action-readiness surface", description: "The planning surface is declared separately from observed heat and spectral bottlenecks." },
  "thermal-metadata": { title: "Thermal metadata", description: "Thermal source metadata is registered with provenance." },
};

function stepState(check: CityOnboardingCheck) {
  if (check.status === "ready") return { label: "Verified", className: "is-ready", symbol: "✓" };
  if (check.status === "blocked") return { label: "Blocked", className: "is-blocked", symbol: "!" };
  if (check.status === "prepared") return { label: "Prepared", className: "is-pending", symbol: "•" };
  if (check.status === "review_required") return { label: "Review needed", className: "is-pending", symbol: "•" };
  return { label: check.status === "partial" ? "Needs work" : check.status === "waiting" ? "Waiting" : "Not supplied", className: "is-pending", symbol: "•" };
}

export function CityOnboardingPipeline({ cityId }: { cityId: string }) {
  const contractQuery = useQuery({
    queryKey: ["city-onboarding-contract", cityId],
    queryFn: () => getCityOnboardingContract(cityId),
    staleTime: 0,
  });

  if (contractQuery.isLoading) return <div className="city-onboarding-pipeline"><p className="muted">Checking onboarding gates…</p></div>;
  if (contractQuery.isError || !contractQuery.data) return <div className="city-onboarding-pipeline"><p className="full-span-error">Could not load the onboarding contract. Retry after the API is available.</p></div>;

  const contract = contractQuery.data;
  const finalState = contract.ready ? "is-ready" : contract.status === "blocked" ? "is-blocked" : "is-pending";
  const scopedReview = contract.evidenceScope === "coverage_constrained_review";
  const modeledException = contract.readinessLabel.toLowerCase().includes("modeled");
  const completedChecks = contract.checks.filter((check) => check.status === "ready").length;
  const progressPct = contract.ready ? 100 : Math.round((completedChecks / contract.checks.length) * 100);
  const activation = contract.activationSla ?? {
    contractVersion: 1 as const,
    targetMinutes: 30 as const,
    scope: "interactive_city_workspace" as const,
    status: contract.capabilities.boundary ? "activated" as const : "waiting_for_scope_or_boundary" as const,
    achieved: contract.capabilities.boundary,
    milestones: [
      { id: "workspace" as const, label: "City workspace", status: "ready" as const, targetMinutes: 2, detail: "City workspace available." },
      { id: "scope-and-boundary" as const, label: "Scope and boundary map", status: contract.capabilities.boundary ? "ready" as const : "waiting" as const, targetMinutes: 20, detail: "Boundary workspace state." },
      { id: "thermal-evidence" as const, label: "Thermal evidence", status: contract.capabilities.thermal ? "ready" as const : "background" as const, targetMinutes: null, detail: "Evidence progresses independently." },
      { id: "full-study-release" as const, label: "Full study release", status: contract.ready ? "ready" as const : "review_required" as const, targetMinutes: null, detail: "Release review remains separate." },
    ],
    excludedFromSla: [],
    promise: "Users can enter a city-scoped boundary workspace within 30 minutes when identity, legal scope, and a valid boundary are supplied.",
  };

  return (
    <section className="city-onboarding-pipeline" aria-labelledby="onboarding-pipeline-title">
      <div className="city-onboarding-pipeline-heading">
        <div>
          <div className="eyebrow">Executable onboarding contract</div>
          <h2 id="onboarding-pipeline-title">{contract.cityName} pipeline</h2>
          <p>Every gate is checked against the same server contract used by deployment validation. Verify a step again after supplying its evidence.</p>
        </div>
        <span className={`city-pipeline-status ${finalState}`}>{contract.readinessLabel}</span>
      </div>
      <div className="city-pipeline-progress-summary" aria-live="polite">
        <div className={`city-pipeline-callout ${activation.achieved ? "is-ready" : ""}`}>
          <strong>{activation.achieved ? "City workspace activated" : "Activate the city workspace first"}</strong>
          <p>{activation.promise}</p>
          <div className="quick-links" aria-label="City activation milestones">
            {activation.milestones.map((milestone) => (
              <div key={milestone.id} className={`city-activation-milestone is-${milestone.status}`}>
                <span aria-hidden="true">{milestone.status === "ready" ? "✓" : milestone.status === "background" ? "↻" : "•"}</span>
                <div><strong>{milestone.label}</strong><small>{milestone.status === "background" ? "Continues in background" : milestone.status === "review_required" ? "Independent review" : milestone.targetMinutes ? `Target: ${milestone.targetMinutes} min` : "Pending"}</small></div>
              </div>
            ))}
          </div>
          <p className="muted">The 30-minute target covers a usable city boundary workspace. Evidence acquisition and scientific release continue without blocking it.</p>
        </div>
        <div className="city-pipeline-progress-summary-topline"><strong>{completedChecks} of {contract.checks.length} gates verified</strong><button type="button" className="text-button" onClick={() => void contractQuery.refetch()} disabled={contractQuery.isFetching}>{contractQuery.isFetching ? "Refreshing…" : "Refresh checks"}</button></div>
        <div className="city-pipeline-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progressPct} aria-label={`${contract.cityName} onboarding progress`}>
          <span style={{ width: `${progressPct}%` }} />
        </div>
        <p className="muted">Progress reflects verified evidence, not files that have merely been named or staged.</p>
      </div>
      {contract.candidateEvidence.length > 0 ? (
        <div className="city-pipeline-callout city-pipeline-candidate-review">
          <strong>{scopedReview ? "Validated evidence ready for scoped review" : "Candidate evidence ready for review"}</strong>
          <p>{scopedReview ? "Automated provenance, geometry, field, alignment, and scope checks passed. The evidence is useful for investigation within its verified coverage, while local/domain review and sensitivity testing remain before citywide promotion." : "These source-backed artifacts were derived and checked, but they are not active production layers or citywide recommendations."}</p>
          <ul>
            {contract.candidateEvidence.map((candidate) => <li key={candidate.id}><strong>{candidate.label}</strong><span>{candidate.detail}</span></li>)}
          </ul>
        </div>
      ) : null}
      <div className="quick-links" style={{ marginTop: 16 }}>
        <Link to="/cities/$cityId" params={{ cityId }} search={{ view: "explore" }} className="button-link">
          Open {contract.cityName} boundary map
        </Link>
        {!contract.ready ? <Link to="/cities/$cityId" params={{ cityId }} hash="city-data-registration" className="button-link secondary">Continue data registration</Link> : null}
        <span className="muted">{scopedReview ? "All registered layers are available for scoped investigation; the evidence scope remains visible on every map." : "Boundary orientation is available; thermal and spectral layers remain gated."}</span>
      </div>

      <div className="city-pipeline-progress" aria-label="Onboarding progress">
        {contract.checks.map((check, index) => {
          const state = stepState(check);
          return <span key={check.id} className={`city-pipeline-progress-item ${state.className}`} title={STEP_COPY[check.id]?.title ?? check.id}>
            <span aria-hidden="true">{state.symbol}</span><span className="city-pipeline-progress-label">{index + 1}</span>
          </span>;
        })}
        <span className={`city-pipeline-progress-item ${finalState}`} title="Release gate"><span aria-hidden="true">{contract.ready ? "✓" : "→"}</span><span className="city-pipeline-progress-label">Go</span></span>
      </div>

      <ol className="city-pipeline-steps">
        {contract.checks.map((check, index) => {
          const copy = STEP_COPY[check.id] ?? { title: check.id, description: "Contract check returned by the city registry." };
          const state = stepState(check);
          return (
            <li key={check.id} className={`city-pipeline-step ${state.className}`}>
              <div className="city-pipeline-step-marker" aria-hidden="true">{state.symbol}</div>
              <div className="city-pipeline-step-content">
                <div className="city-pipeline-step-topline">
                  <div><span className="city-pipeline-step-number">Step {index + 1}</span><h3>{copy.title}</h3></div>
                  <span className="city-pipeline-step-state">{state.label}</span>
                </div>
                <p className="muted">{copy.description}</p>
                <p>{check.detail}</p>
                <span className="muted">Server-checked</span>
              </div>
            </li>
          );
        })}
        <li className={`city-pipeline-step ${finalState}`}>
          <div className="city-pipeline-step-marker" aria-hidden="true">{contract.ready ? "✓" : "→"}</div>
          <div className="city-pipeline-step-content">
            <div className="city-pipeline-step-topline"><div><span className="city-pipeline-step-number">Release gate</span><h3>{scopedReview ? "Ready for scoped investigation" : "Ready for full study"}</h3></div><span className="city-pipeline-step-state">{contract.ready ? (scopedReview ? "Validated" : "Approved") : "Held"}</span></div>
            <p>{contract.ready ? (scopedReview ? "All required technical onboarding checks passed. The city is ready for evidence-led investigation within the verified coverage and declared component scope." : modeledException ? "The city is released with a transparent modeled-cell exception. Better QA-valid observations can replace those estimates without changing the observed cells or the method." : "All required onboarding checks passed. The city can enter the full-study workflow.") : "The city remains safely upload-first. No full-study claim is made until the missing evidence gates pass."}</p>
          </div>
        </li>
      </ol>

      {contract.errors.length > 0 ? <div className="city-pipeline-callout is-blocked"><strong>Blocking issues</strong>{contract.errors.map((item) => <p key={item}>{item}</p>)}</div> : null}
      {contract.warnings.length > 0 ? <div className="city-pipeline-callout"><strong>What is still needed</strong>{contract.warnings.map((item) => <p key={item}>{item}</p>)}</div> : null}
      {contract.nextSteps.length > 0 ? <div className="city-pipeline-callout"><strong>Next actions</strong><ol>{contract.nextSteps.map((item) => <li key={item}>{item}</li>)}</ol></div> : null}
    </section>
  );
}
