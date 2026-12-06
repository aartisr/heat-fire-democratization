import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { getAddressAdviceContext, getHeatSinkAnalysis, listInterventions } from "../lib/api";
import {
  addressAdviceLimits,
  addressAdviceRoles,
  addressAdviceSources,
  addressAdviceStudyCities,
  approximatePlaceError,
  buildAddressAdvicePlan,
  buildOutreachMessage,
  buildPersonalizedInterventions,
  buildPrintableBriefMarkdown,
  displayPlace,
  getMultilingualQuickCard,
  planLanguages,
  simulateDiurnalComfort,
  summarizeBostonQuadrants,
  type AddressAdviceInput,
  type AddressAdviceRole,
  type BudgetTier,
  type CoolingProfileOptions,
  type ExposureProfile,
  type HeatSeverity,
  type HouseholdSensitivity,
} from "../lib/address-advice";
import { BostonPilotReadiness } from "./boston-pilot-readiness";
import { PrivateReportPreparation } from "./private-report-preparation";
import { ContributionNetwork } from "./contribution-network";
import { DiurnalCoolingChart } from "./diurnal-cooling-chart";

const initialInput: AddressAdviceInput = {
  placeLabel: "",
  cityId: "boston",
  placeMode: "label",
  coarseAreaId: "central",
  role: "renter",
};

const initialProfile: CoolingProfileOptions = {
  exposure: "west_glass",
  budgetTier: "diy",
  heatSeverity: "heatwave",
  sensitivities: ["cost_constrained"],
  language: "en",
};

const EXPOSURE_OPTIONS: Array<{ value: ExposureProfile; label: string }> = [
  { value: "standard", label: "Shaded or lower-floor unit" },
  { value: "west_glass", label: "West-facing windows / afternoon sun" },
  { value: "top_floor", label: "Top floor / hot ceiling or roof" },
  { value: "outdoor_commute", label: "Transit, walking, or outdoor work" },
];

const BUDGET_OPTIONS: Array<{ value: BudgetTier; label: string }> = [
  { value: "zero", label: "$0 today" },
  { value: "diy", label: "$1–$150 DIY" },
  { value: "upgrade", label: "$250–$5k+" },
  { value: "community", label: "Block / grant" },
];

const SEVERITY_OPTIONS: Array<{ value: HeatSeverity; label: string }> = [
  { value: "warm", label: "Warm (86°F)" },
  { value: "heatwave", label: "Heat wave (93°F)" },
  { value: "extreme", label: "Extreme (99°F)" },
];

const SENSITIVITY_OPTIONS: Array<{ value: HouseholdSensitivity; label: string }> = [
  { value: "older_adult", label: "Older adults or young children" },
  { value: "cost_constrained", label: "Limited AC / electric-bill concern" },
  { value: "respiratory", label: "Asthma, heart, or heat-sensitive meds" },
  { value: "outdoor_worker", label: "Daytime outdoor work or transit" },
];

export function AddressActionPlan() {
  const [input, setInput] = useState<AddressAdviceInput>(initialInput);
  const [profile, setProfile] = useState<CoolingProfileOptions>(initialProfile);
  const [checkedIds, setCheckedIds] = useState<string[]>(["night-flush-timing", "cooling-center-transit"]);
  const [started, setStarted] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [copiedTarget, setCopiedTarget] = useState<"outreach" | "brief" | null>(null);

  const plan = buildAddressAdvicePlan(input);
  const selectedCity = addressAdviceStudyCities.find((city) => city.id === input.cityId) ?? addressAdviceStudyCities[0];

  // Privacy invariant: only input.cityId is ever sent to the server.
  // Place labels, exposures, budgets, and household sensitivities remain strictly in this browser.
  const contextQuery = useQuery({
    queryKey: ["address-advice-context", input.cityId],
    queryFn: () => getAddressAdviceContext(input.cityId),
    enabled: started,
    staleTime: 5 * 60 * 1000,
  });

  const studyGridQuery = useQuery({
    queryKey: ["address-plan-study-grid", input.cityId],
    queryFn: () => getHeatSinkAnalysis({ cityId: input.cityId }),
    enabled: started,
    staleTime: 5 * 60 * 1000,
  });

  const interventionsQuery = useQuery({
    queryKey: ["address-plan-city-interventions"],
    queryFn: () => listInterventions(),
    enabled: started,
    staleTime: 5 * 60 * 1000,
  });

  const personalizedInterventions = useMemo(
    () => buildPersonalizedInterventions(input, profile),
    [input, profile],
  );

  const checkedReliefC = useMemo(
    () => personalizedInterventions
      .filter((item) => checkedIds.includes(item.id))
      .reduce((sum, item) => sum + item.reliefDeltaC, 0),
    [personalizedInterventions, checkedIds],
  );

  const simulation = useMemo(
    () => simulateDiurnalComfort({
      heatSeverity: profile.heatSeverity,
      exposure: profile.exposure,
      checkedReliefC,
    }),
    [profile.heatSeverity, profile.exposure, checkedReliefC],
  );

  const quadrants = useMemo(
    () => summarizeBostonQuadrants(studyGridQuery.data?.rankedZones ?? []),
    [studyGridQuery.data],
  );

  const quickCard = useMemo(
    () => getMultilingualQuickCard(profile.language),
    [profile.language],
  );

  const outreachMessage = useMemo(
    () => buildOutreachMessage(
      input,
      profile,
      personalizedInterventions.filter((i) => checkedIds.includes(i.id)).map((i) => i.title),
    ),
    [input, profile, personalizedInterventions, checkedIds],
  );

  const publicBenchmarks = useMemo(
    () => (interventionsQuery.data ?? []).filter((item) => item.costStatus === "verified_unit_cost").slice(0, 4),
    [interventionsQuery.data],
  );

  const update = <K extends keyof AddressAdviceInput>(key: K, value: AddressAdviceInput[K]) => {
    setInput((current) => ({ ...current, [key]: value }));
  };

  const updateProfile = <K extends keyof CoolingProfileOptions>(key: K, value: CoolingProfileOptions[K]) => {
    setProfile((current) => ({ ...current, [key]: value }));
  };

  const toggleSensitivity = (value: HouseholdSensitivity) => {
    setProfile((current) => {
      const exists = current.sensitivities.includes(value);
      return {
        ...current,
        sensitivities: exists
          ? current.sensitivities.filter((item) => item !== value)
          : [...current.sensitivities, value],
      };
    });
  };

  const toggleAction = (id: string) => {
    setCheckedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const applyPreset = (
    nextInput: AddressAdviceInput,
    nextProfile: CoolingProfileOptions,
    defaultChecked: string[],
  ) => {
    setInput(nextInput);
    setProfile(nextProfile);
    setCheckedIds(defaultChecked);
    setPlaceError(null);
    setStarted(true);
  };

  const handleCopy = async (text: string, target: "outreach" | "brief") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => setCopiedTarget((curr) => (curr === target ? null : curr)), 2200);
    } catch {
      setCopiedTarget(null);
    }
  };

  const handleDownloadBrief = () => {
    const markdown = buildPrintableBriefMarkdown({
      input,
      profile,
      interventions: personalizedInterventions,
      checkedIds,
      simulation,
      outreachDraft: outreachMessage,
    });
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `cooling-plan-${input.cityId}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const completedInView = personalizedInterventions.filter((i) => checkedIds.includes(i.id)).length;

  return (
    <section className="page-stack address-plan-page">
      <header className="address-plan-hero">
        <div>
          <p className="eyebrow">Personal starting point · privacy first</p>
          <h1>Your cooling action plan.</h1>
          <p className="address-plan-lede">Turn an approximate neighborhood, role, and building exposure into timed passive-cooling steps, Mass Save and 311 resources, and steward-ready drafts—without turning a home address into a risk score.</p>
          <div className="address-plan-trust-row" aria-label="Plan safeguards">
            <span>Private by default</span>
            <span>Neighborhood-scale only</span>
            <span>Not medical advice</span>
          </div>
        </div>
        <aside className="address-plan-safety-card">
          <p className="eyebrow">First, today’s heat</p>
          <h2>Need immediate heat guidance?</h2>
          <p>Use official local health information for current conditions, Boston 311 cooling locations, and urgent symptoms.</p>
          <a className="button-link" href={addressAdviceSources.cdc.url}>Open CDC heat guidance <span aria-hidden="true">↗</span></a>
        </aside>
      </header>

      <section className="address-plan-workspace" aria-labelledby="address-plan-start-title">
        <div className="address-plan-form-copy">
          <p className="eyebrow">01 · Set your context</p>
          <h2 id="address-plan-start-title">One short prompt. A high-leverage action brief.</h2>
          <p>Use a neighborhood, ZIP code, intersection, or rough study area. Everything you type or toggle stays in this browser only; it does not geocode, save, or transmit the location. <a href={addressAdviceSources.uswds.url}>Read the USWDS address guidance <span aria-hidden="true">↗</span></a>.</p>

          <div className="cp-preset-block">
            <span className="cp-preset-label">Quick starting scenarios</span>
            <div className="cp-preset-buttons">
              <button
                type="button"
                className="cp-preset-btn"
                onClick={() => applyPreset(
                  { placeLabel: "East Boston", cityId: "boston", placeMode: "label", coarseAreaId: "east", role: "renter" },
                  { exposure: "west_glass", budgetTier: "diy", heatSeverity: "heatwave", sensitivities: ["cost_constrained"], language: "es" },
                  ["night-flush-timing", "exterior-shade-screen", "cooling-center-transit"],
                )}
              >
                East Boston renter · West sun
              </button>
              <button
                type="button"
                className="cp-preset-btn"
                onClick={() => applyPreset(
                  { placeLabel: "02124", cityId: "boston", placeMode: "label", coarseAreaId: "south", role: "owner" },
                  { exposure: "top_floor", budgetTier: "upgrade", heatSeverity: "extreme", sensitivities: ["older_adult", "cost_constrained"], language: "en" },
                  ["night-flush-timing", "mass-save-weatherization", "cool-roof-envelope"],
                )}
              >
                Top-floor owner · Mass Save
              </button>
              <button
                type="button"
                className="cp-preset-btn"
                onClick={() => applyPreset(
                  { placeLabel: "Dudley & Washington", cityId: "boston", placeMode: "label", coarseAreaId: "central", role: "community" },
                  { exposure: "outdoor_commute", budgetTier: "community", heatSeverity: "heatwave", sensitivities: ["outdoor_worker", "older_adult"], language: "en" },
                  ["cooling-center-transit", "corridor-shade-steward", "hydration-shift-protocol"],
                )}
              >
                Transit &amp; corridor coalition
              </button>
            </div>
          </div>
        </div>

        <form
          className="address-plan-form"
          onSubmit={(event) => {
            event.preventDefault();
            const error = input.placeMode === "label" ? approximatePlaceError(input.placeLabel) : null;
            setPlaceError(error);
            if (!error) setStarted(true);
          }}
        >
          <fieldset>
            <legend>Choose an approximate place</legend>
            <div className="address-plan-choice-row">
              <label><input type="radio" name="place-mode" checked={input.placeMode === "label"} onChange={() => update("placeMode", "label")} /> Neighborhood, ZIP, or intersection</label>
              <label><input type="radio" name="place-mode" checked={input.placeMode === "study_area"} onChange={() => update("placeMode", "study_area")} /> Rough study area</label>
            </div>
          </fieldset>

          {input.placeMode === "label" ? (
            <label className="address-plan-field">
              <span>Neighborhood, ZIP code, or intersection</span>
              <input
                value={input.placeLabel}
                autoComplete="off"
                aria-describedby="approximate-place-help"
                aria-invalid={Boolean(placeError)}
                onChange={(event) => {
                  update("placeLabel", event.target.value);
                  setPlaceError(approximatePlaceError(event.target.value));
                }}
                placeholder="For example: East Boston, 02128, or Main & First"
              />
              <small id="approximate-place-help">Street-address-like entries and precise coordinates are rejected. This label stays in this browser and is never sent to the evidence service.</small>
              {placeError ? <small className="address-plan-field-error" role="alert">{placeError}</small> : null}
            </label>
          ) : (
            <label className="address-plan-field">
              <span>Rough Boston study area</span>
              <select value={input.coarseAreaId} onChange={(event) => update("coarseAreaId", event.target.value)}>
                {selectedCity.coarseAreas.map((area) => <option key={area.id} value={area.id}>{area.label}</option>)}
              </select>
            </label>
          )}

          <div className="cp-form-split">
            <label className="address-plan-field">
              <span>What is your role?</span>
              <select value={input.role} onChange={(event) => update("role", event.target.value as AddressAdviceRole)}>
                {addressAdviceRoles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
              </select>
            </label>

            <label className="address-plan-field">
              <span>Which study city should provide context?</span>
              <select value={input.cityId} onChange={(event) => update("cityId", event.target.value)}>
                {addressAdviceStudyCities.map((city) => <option key={city.id} value={city.id}>{city.label}</option>)}
              </select>
            </label>
          </div>

          <div className="cp-form-split">
            <label className="address-plan-field">
              <span>Primary heat exposure (browser only)</span>
              <select value={profile.exposure} onChange={(event) => updateProfile("exposure", event.target.value as ExposureProfile)}>
                {EXPOSURE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </label>

            <div className="address-plan-field">
              <span>Practical budget focus</span>
              <div className="cp-segmented" role="group" aria-label="Budget focus">
                {BUDGET_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={profile.budgetTier === opt.value ? "is-active" : ""}
                    onClick={() => updateProfile("budgetTier", opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <fieldset>
            <legend>Household or corridor priorities (optional, browser only)</legend>
            <div className="cp-check-grid">
              {SENSITIVITY_OPTIONS.map((opt) => {
                const active = profile.sensitivities.includes(opt.value);
                return (
                  <label key={opt.value} className={`cp-check-pill ${active ? "is-checked" : ""}`}>
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleSensitivity(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="cp-submit-row">
            <button className="button-link" type="submit">Create my starting plan <span aria-hidden="true">→</span></button>
            {started ? (
              <button
                className="address-plan-clear"
                type="button"
                onClick={() => {
                  setInput(initialInput);
                  setProfile(initialProfile);
                  setStarted(false);
                  setPlaceError(null);
                }}
              >
                Clear this plan
              </button>
            ) : null}
          </div>
        </form>
      </section>

      {started ? (
        <section className="address-plan-results" aria-live="polite" aria-labelledby="address-plan-results-title">
          <div className="address-plan-results-heading">
            <div>
              <p className="eyebrow">02 · Your next steps</p>
              <h2 id="address-plan-results-title">A practical plan for {displayPlace(input)}.</h2>
            </div>
            <div className="cp-export-toolbar">
              <span className="address-plan-browser-note">Approximate place · only in this browser</span>
              <button type="button" className="cp-action-btn" onClick={handleDownloadBrief}>
                Download brief (.md)
              </button>
              <button type="button" className="cp-action-btn" onClick={() => window.print()}>
                Print 1-page sheet
              </button>
            </div>
          </div>

          <p className="address-plan-result-intro">
            This is an action menu, not a diagnosis. Check off feasible actions below to preview how timing and shade shift your daily thermal curve, then bring one well-framed question to the people who can help change the place.
          </p>

          <div className="address-plan-action-grid">
            {plan.map((group) => (
              <article className="address-plan-action-card" key={group.title}>
                <p className="eyebrow">{group.eyebrow}</p>
                <h3>{group.title}</h3>
                <p>{group.description}</p>
                <ol>{group.actions.map((action) => <li key={action}>{action}</li>)}</ol>
                <p className="address-plan-source-line">
                  Guidance basis: {group.sources.map((sourceId, index) => {
                    const source = addressAdviceSources[sourceId];
                    return <span key={sourceId}>{index ? ", " : ""}<a href={source.url}>{source.label} <span aria-hidden="true">↗</span></a></span>;
                  })}
                </p>
              </article>
            ))}
          </div>

          <section className="cp-portfolio-panel" aria-labelledby="cp-portfolio-title">
            <div className="cp-portfolio-head">
              <div>
                <p className="eyebrow">03 · Prioritized action &amp; cost matrix</p>
                <h3 id="cp-portfolio-title">Ranked cooling actions for your role and exposure</h3>
                <p>Select the actions you plan to try. The thermal timing chart below updates live to reflect illustrative shade and night-flush effects.</p>
              </div>
              <div className="cp-progress-summary">
                <strong>{completedInView} / {personalizedInterventions.length}</strong>
                <span>actions selected</span>
              </div>
            </div>

            <div className="cp-intervention-grid">
              {personalizedInterventions.map((item) => {
                const isChecked = checkedIds.includes(item.id);
                return (
                  <article key={item.id} className={`cp-intervention-card ${isChecked ? "is-selected" : ""}`}>
                    <div className="cp-intervention-top">
                      <label className="cp-intervention-toggle">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleAction(item.id)}
                        />
                        <span>{item.horizon}</span>
                      </label>
                      <span className="cp-intervention-cost">{item.costRange}</span>
                    </div>
                    <h4>{item.title}</h4>
                    <p className="cp-intervention-steps">{item.steps}</p>
                    <dl className="cp-intervention-meta">
                      <div>
                        <dt>When to act</dt>
                        <dd>{item.timingWindow}</dd>
                      </div>
                      <div>
                        <dt>Cooling mechanism</dt>
                        <dd>{item.mechanism}</dd>
                      </div>
                      <div>
                        <dt>Program / legal lever</dt>
                        <dd>{item.programOrRight}</dd>
                      </div>
                    </dl>
                    <p className="cp-intervention-note">{item.estimatedEffectNote}</p>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="cp-diurnal-panel" aria-label="Diurnal cooling schedule simulator">
            <div className="cp-severity-bar">
              <span>Compare heat-day scenario:</span>
              <div className="cp-segmented" role="group" aria-label="Heat event severity">
                {SEVERITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={profile.heatSeverity === opt.value ? "is-active" : ""}
                    onClick={() => updateProfile("heatSeverity", opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <DiurnalCoolingChart simulation={simulation} checkedCount={completedInView} />
          </section>

          <article className="address-plan-context-card" aria-live="polite">
            <div>
              <p className="eyebrow">Neighborhood evidence · {contextQuery.data?.cityName ?? "Loading study context"}</p>
              <h3>{contextQuery.data?.analysisScale ?? "Checking the study scale…"}</h3>
              <p>{contextQuery.data?.coverage ?? "This check never receives the location label you entered."} <a href={addressAdviceSources.epa.url}>Read EPA EnviroAtlas data-scale guidance <span aria-hidden="true">↗</span></a>.</p>
            </div>
            {contextQuery.isError ? <p className="address-plan-context-error">Study context is temporarily unavailable. Your safety and action plan remains available.</p> : null}
            {contextQuery.data ? (
              <>
                <ul className="address-plan-layer-list">
                  {contextQuery.data.layers.map((layer) => (
                    <li key={layer.label}>
                      <strong>{layer.label}</strong>
                      <span>{layer.detail}</span>
                      <small>Source: {layer.artifactUrl ? <a href={layer.artifactUrl}>{layer.sourceName}</a> : layer.sourceName} · {layer.provider}{layer.resolutionM ? ` · ${layer.resolutionM} m` : ""}</small>
                    </li>
                  ))}
                </ul>
                <p className="address-plan-spectral-state"><strong>Spectral result: not shown.</strong> {contextQuery.data.spectralDetail}</p>
              </>
            ) : null}

            {studyGridQuery.data || publicBenchmarks.length > 0 ? (
              <div className="cp-boston-study-box">
                <div className="cp-study-subgrid">
                  {studyGridQuery.data ? (
                    <div>
                      <p className="eyebrow">Bundled Boston grid metrics · citywide context</p>
                      <h4>{studyGridQuery.data.summary.totalCells} study cells · {studyGridQuery.data.summary.bridgeableCells} Cheeger seam corridors</h4>
                      <p className="cp-study-subcopy">Aggregated 70m–100m satellite and canopy-graph screening across five coarse Boston sectors (never a parcel score):</p>
                      <div className="cp-quadrant-table-wrap">
                        <table className="cp-quadrant-table">
                          <thead>
                            <tr>
                              <th>Coarse sector</th>
                              <th>Study cells</th>
                              <th>Mean potential</th>
                              <th>Seam cells</th>
                            </tr>
                          </thead>
                          <tbody>
                            {quadrants.map((q) => (
                              <tr key={q.areaId} className={input.placeMode === "study_area" && input.coarseAreaId === q.areaId ? "is-highlighted" : ""}>
                                <td>{q.label}</td>
                                <td>{q.cellCount}</td>
                                <td>{q.meanPotentialScore.toFixed(1)}</td>
                                <td>{q.cheegerSeamCells}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : null}

                  {publicBenchmarks.length > 0 ? (
                    <div>
                      <p className="eyebrow">Public cost anchors · seed municipal benchmarks</p>
                      <h4>What neighborhood-scale interventions cost in Boston plans</h4>
                      <ul className="cp-benchmark-list">
                        {publicBenchmarks.map((item) => (
                          <li key={item.id}>
                            <strong>{item.name}</strong>
                            <span>
                              {item.unitCostUsd != null ? `$${item.unitCostUsd.toLocaleString()} / ${item.measurementUnit}` : item.measurementUnit}
                            </span>
                            <small>{item.sourceNote}</small>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </article>

          <section className="cp-comm-grid" aria-label="Multilingual summary and outreach letter">
            <article className="cp-multilingual-card">
              <div className="cp-multilingual-head">
                <div>
                  <p className="eyebrow">Household &amp; neighbor fridge sheet</p>
                  <h3>{quickCard.heading}</h3>
                </div>
                <div className="cp-lang-pills" role="group" aria-label="Quick card language">
                  {planLanguages.map((lang) => (
                    <button
                      key={lang.id}
                      type="button"
                      className={profile.language === lang.id ? "is-active" : ""}
                      onClick={() => updateProfile("language", lang.id)}
                    >
                      {lang.label}
                    </button>
                  ))}
                </div>
              </div>
              <ul className="cp-quick-card-list">
                <li><strong>Safety:</strong> {quickCard.safetyLine}</li>
                <li><strong>Windows:</strong> {quickCard.windowLine}</li>
                <li><strong>Support:</strong> {quickCard.supportLine}</li>
                <li><strong>Privacy:</strong> {quickCard.privacyLine}</li>
              </ul>
            </article>

            <article className="cp-outreach-card">
              <div className="cp-outreach-head">
                <div>
                  <p className="eyebrow">Ready-to-send template · stays in browser</p>
                  <h3>Copyable message for your role</h3>
                </div>
                <button
                  type="button"
                  className="cp-action-btn"
                  onClick={() => handleCopy(outreachMessage, "outreach")}
                >
                  {copiedTarget === "outreach" ? "Copied to clipboard" : "Copy outreach draft"}
                </button>
              </div>
              <pre className="cp-outreach-pre">{outreachMessage}</pre>
            </article>
          </section>

          <article className="address-plan-evidence-gate">
            <div>
              <p className="eyebrow">Evidence gate</p>
              <h3>Neighborhood evidence comes before a spectral lens.</h3>
              <p>The selected city is evaluated only when its registered evidence supports it. Address-level spectral interpretation will appear only when location coverage, layer quality, resolution, graph connectivity, and sensitivity checks pass.</p>
            </div>
            <Link className="button-link secondary" to="/cities/$cityId" params={{ cityId: input.cityId }}>Inspect city evidence</Link>
          </article>

          {selectedCity.id === "boston" ? <BostonPilotReadiness /> : null}
          <PrivateReportPreparation />
          <ContributionNetwork />
        </section>
      ) : null}

      <section className="address-plan-boundary" aria-labelledby="address-plan-boundary-title">
        <div>
          <p className="eyebrow">Always visible</p>
          <h2 id="address-plan-boundary-title">What this plan will not tell you.</h2>
        </div>
        <ul>{addressAdviceLimits.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      </section>

      <details className="address-plan-method">
        <summary>How the address-level service will earn a spectral result</summary>
        <p>Before a spectral interpretation is shown, the service must use supported city coverage, dated public layers at an appropriate neighborhood scale, documented quality checks, a connected analysis graph, and a sensitivity check. Read the complete <a href="https://github.com/aartisr/urban-heat-democratization/blob/main/docs/ADDRESS_LEVEL_SPECTRAL_URBANISM_ADVICE.md">address-level evidence contract</a>.</p>
        <p className="address-plan-reference-list">External guidance used here: <a href={addressAdviceSources.cdc.url}>CDC heat guidance</a> · <a href={addressAdviceSources.uswds.url}>USWDS address guidance</a> · <a href={addressAdviceSources.epa.url}>EPA EnviroAtlas data scale</a>.</p>
      </details>
    </section>
  );
}
