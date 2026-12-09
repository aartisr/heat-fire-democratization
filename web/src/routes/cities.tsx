import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createColumnHelper, getCoreRowModel, useReactTable } from "@tanstack/react-table";

import { WorkflowHeader } from "../components/workflow-header";
import { CityOnboardingForm } from "../components/city-onboarding-form";
import { CityOnboardingPipeline } from "../components/city-onboarding-pipeline";
import { getCity, getCityExperience, getCityReadiness, getCityTrustAudit, listCities, listCityExperiences } from "../lib/api";
import type { CityProfile } from "../lib/types";
import { isCityBundled } from "../lib/city-readiness";

const columnHelper = createColumnHelper<CityProfile>();
const EMPTY_CITY_ROWS: CityProfile[] = [];

export function CitiesPage() {
  const queryClient = useQueryClient();
  const citiesQuery = useQuery({ queryKey: ["cities"], queryFn: () => listCities() });
  const experiencesQuery = useQuery({ queryKey: ["city-experiences"], queryFn: listCityExperiences });
  const [citySearch, setCitySearch] = useState("");
  const [cityFilter, setCityFilter] = useState<"all" | "ready" | "needs-data">("all");
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [activeOnboardingCityId, setActiveOnboardingCityId] = useState<string | null>(null);
  const cityRows = citiesQuery.data ?? EMPTY_CITY_ROWS;
  const catalogCities = useMemo(() => cityRows.filter((city) => city.id !== "custom"), [cityRows]);
  const experienceByCityId = new Map((experiencesQuery.data ?? []).map((experience) => [experience.cityId, experience]));
  // The catalog/API readiness is authoritative; experience metadata only
  // enriches the card and must never make a bundled city look upload-first.
  const boundaryReadyCities = catalogCities.filter((city) => !isCityBundled(city) && city.boundaryAvailable && city.releaseStage !== "validated_review" && !city.reviewCandidateAvailable);
  const uploadFirstCities = catalogCities.filter((city) => !isCityBundled(city) && !city.boundaryAvailable && city.releaseStage !== "validated_review" && !city.reviewCandidateAvailable);
  const normalizedSearch = citySearch.trim().toLowerCase();
  const visibleCities = catalogCities.filter((city) => {
    const matchesSearch = !normalizedSearch || [city.name, city.region, city.id].some((value) => value.toLowerCase().includes(normalizedSearch));
    const isReady = isCityBundled(city);
    const matchesFilter = cityFilter === "all" || (cityFilter === "ready" ? isReady : !isReady);
    return matchesSearch && matchesFilter;
  });
  const comparisonCities = comparisonIds
    .map((cityId) => catalogCities.find((city) => city.id === cityId))
    .filter((city): city is CityProfile => Boolean(city));

  const toggleComparison = (cityId: string) => {
    setComparisonIds((current) => {
      if (current.includes(cityId)) return current.filter((id) => id !== cityId);
      if (current.length >= 3) return current;
      return [...current, cityId];
    });
  };

  const prefetchCityDetail = (cityId: string) => {
    void import("../routes/city-detail");
    void Promise.all([
      queryClient.prefetchQuery({ queryKey: ["city", cityId], queryFn: () => getCity(cityId), staleTime: 60_000 }),
      queryClient.prefetchQuery({ queryKey: ["city-experience", cityId], queryFn: () => getCityExperience(cityId), staleTime: 60_000 }),
      queryClient.prefetchQuery({ queryKey: ["city-readiness", cityId], queryFn: () => getCityReadiness(cityId), staleTime: 60_000 }),
      queryClient.prefetchQuery({ queryKey: ["city-trust-audit", cityId], queryFn: () => getCityTrustAudit(cityId), staleTime: 60_000 }),
    ]);
  };

  const columns = useMemo(() => [
    columnHelper.accessor("name", {
      header: "City",
      cell: (info) => (
        <Link
          to="/cities/$cityId"
          params={{ cityId: info.row.original.id }}
          onMouseEnter={() => prefetchCityDetail(info.row.original.id)}
          onFocus={() => prefetchCityDetail(info.row.original.id)}
        >
          {info.getValue()}
        </Link>
      ),
    }),
    columnHelper.accessor("region", { header: "Region" }),
    columnHelper.accessor("population", { header: "Population" }),
    columnHelper.accessor("status", { header: "Status" }),
    columnHelper.accessor("baselineTempC", {
      header: "Baseline °C",
      cell: (info) => {
        const value = info.getValue();
        return value == null ? "Not registered" : `${value.toFixed(1)}°C`;
      },
    }),
    columnHelper.accessor("canopyCoverage", { header: "Canopy" }),
    columnHelper.accessor("planningCostMultiplier", { header: "Multiplier", cell: (info) => `${info.getValue().toFixed(2)}x` }),
  ], [queryClient]);

  const table = useReactTable({
    data: cityRows,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const beginStarter = (starterId: string) => {
    const city = catalogCities.find((candidate) => candidate.id === starterId);
    if (!city) return;
    setActiveOnboardingCityId(starterId);
    document.getElementById("city-onboarding-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className="page-stack cities-page">
      <WorkflowHeader wide eyebrow="City directory" title="Choose a city to understand its heat evidence." description="Explore a ready study, compare cities, or start a transparent onboarding path. Every card uses the same evidence contract, so a new city can be added without changing the way people learn the interface." />

      <article className="panel-card premium-section-card city-directory-panel">
        <div className="city-directory-heading">
          <div>
            <div className="eyebrow">Study locations</div>
            <h2>Find the city you want to study</h2>
            <p className="muted">The status describes what is actually available today. “Ready” means the bundled study can open now; “Needs local data” means the city identity exists but the local evidence package still needs to be supplied and checked.</p>
          </div>
          <div className="city-directory-count" aria-live="polite"><strong>{visibleCities.length}</strong><span>{visibleCities.length === 1 ? "city shown" : "cities shown"}</span></div>
        </div>
        <div className="city-directory-controls">
          <label className="city-search-field">
            <span>Search cities</span>
            <input type="search" value={citySearch} onChange={(event) => setCitySearch(event.target.value)} placeholder="Try Boston, New York, or a region" />
          </label>
          <div className="city-filter-group" role="group" aria-label="Filter cities by readiness">
            {(["all", "ready", "needs-data"] as const).map((filter) => (
              <button key={filter} type="button" className={cityFilter === filter ? "active" : ""} aria-pressed={cityFilter === filter} onClick={() => setCityFilter(filter)}>
                {filter === "all" ? "All cities" : filter === "ready" ? "Ready to explore" : "Needs local data"}
              </button>
            ))}
          </div>
        </div>
        {citiesQuery.isPending ? (
          <div className="city-directory-empty" role="status">Loading the city catalog…</div>
        ) : citiesQuery.isError ? (
          <div className="city-directory-empty city-directory-error" role="alert">
            <strong>City catalog unavailable.</strong> The deployment could not load the catalog. Please retry once the API is available.
            <button type="button" className="button-link button-link-secondary" onClick={() => void citiesQuery.refetch()}>Retry</button>
          </div>
        ) : visibleCities.length ? (
          <ul className="city-directory-grid" aria-label="Available study cities">
            {visibleCities.map((city) => {
              const experience = experienceByCityId.get(city.id);
              const isReady = isCityBundled(city);
              const isReviewCandidate = !isReady && (city.releaseStage === "validated_review" || city.reviewCandidateAvailable === true || experience?.reviewCandidateAvailable === true);
              const hasBoundary = isReady || isReviewCandidate || city.boundaryAvailable === true;
              const isCompared = comparisonIds.includes(city.id);
              return (
                <li key={city.id} className={`city-directory-card ${isCompared ? "is-compared" : ""}`}>
                  <div className="city-directory-card-topline">
                    <span className={`city-status-pill ${isReady ? "ready" : isReviewCandidate || hasBoundary ? "review" : "needs-data"}`}><span aria-hidden="true">{isReady ? "●" : isReviewCandidate || hasBoundary ? "◐" : "○"}</span>{isReady ? "Ready" : isReviewCandidate ? "Validated review" : hasBoundary ? "Boundary ready" : "Needs boundary"}</span>
                    <button type="button" className="city-compare-toggle" aria-pressed={isCompared} onClick={() => toggleComparison(city.id)}>{isCompared ? "Compared" : "Compare"}</button>
                  </div>
                  <h3>{city.name}</h3>
                  <p className="city-directory-region">{city.region} · Population {city.population}</p>
                  <p>{experience?.summary ?? city.description}</p>
                  <div className="city-evidence-badges" aria-label={`${city.name} evidence availability`}>
                    <span className={hasBoundary ? "available" : "partial"}>{hasBoundary ? "Boundary" : "Identity"}</span>
                    <span className={isReady ? "available" : isReviewCandidate ? "partial" : "partial"}>{isReady ? "Observed heat" : isReviewCandidate ? "Candidate evidence" : "Evidence staged"}</span>
                    <span className={isReady || isReviewCandidate ? "available" : "partial"}>{isReady ? "Spectral overlays" : isReviewCandidate ? "Scoped overlays" : "Onboarding path"}</span>
                  </div>
                  <div className="city-directory-card-actions">
                    <Link to="/cities/$cityId" params={{ cityId: city.id }} className="button-link" onMouseEnter={() => prefetchCityDetail(city.id)} onFocus={() => prefetchCityDetail(city.id)}>Open city</Link>
                    {!isReady ? <button type="button" className="button-link button-link-secondary" onClick={() => beginStarter(city.id)}>{isReviewCandidate ? "Review onboarding" : hasBoundary ? "Continue onboarding" : "Start onboarding"}</button> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <div className="city-directory-empty" role="status">No cities match “{citySearch}”. Try a broader search or clear the filter.</div>}
        {comparisonCities.length ? (
          <section className="city-comparison" aria-labelledby="city-comparison-title">
            <div className="city-comparison-heading"><div><div className="eyebrow">Side-by-side context</div><h3 id="city-comparison-title">Your comparison ({comparisonCities.length}/3)</h3></div><button type="button" className="text-button" onClick={() => setComparisonIds([])}>Clear comparison</button></div>
            <div className="city-comparison-grid">
              {comparisonCities.map((city) => {
                const isReady = isCityBundled(city);
                const experience = experienceByCityId.get(city.id);
                const isReview = !isReady && (city.releaseStage === "validated_review" || city.reviewCandidateAvailable === true || experience?.reviewCandidateAvailable === true);
                return <article key={city.id}><h4>{city.name}</h4><dl><div><dt>Study status</dt><dd>{isReady ? "Ready to explore" : isReview ? "Validated review" : "Needs local data"}</dd></div><div><dt>Population</dt><dd>{city.population}</dd></div><div><dt>Baseline reference</dt><dd>{city.baselineTempC == null ? "Not registered" : `${city.baselineTempC.toFixed(1)}°C`}</dd></div><div><dt>Evidence package</dt><dd>{isReady ? `${experience?.availablePackageIds.length ?? 0} export packages` : isReview ? "Scoped candidate evidence" : "Not registered"}</dd></div></dl></article>;
              })}
            </div>
            {comparisonIds.length === 3 ? <p className="muted city-comparison-limit">Comparison is limited to three cities so the differences remain readable. Remove one to add another.</p> : null}
          </section>
        ) : <p className="muted city-comparison-hint">Use <strong>Compare</strong> on up to three cards to see their readiness and evidence side by side.</p>}
      </article>

      <article className="panel-card premium-section-card">
        <div className="panel-grid two-col">
          <div className="panel-card nested-card premium-city-card">
            <div className="eyebrow">One shared city flow</div>
            <h2>Read → Explore → Audit</h2>
            <p>Every ready city uses the same three views. Start with the brief, inspect the map, and then review sources and limits.</p>
            <p className="muted">Boston, New York, and Chicago are ready to open from their city cards above.</p>
          </div>
          {uploadFirstCities.length ? <div className="panel-card nested-card premium-city-card">
            <div className="eyebrow">For a new city</div>
            <h2>Upload a boundary</h2>
            <p>{uploadFirstCities.map((city) => city.name).join(", ")} and custom cities use the same onboarding path: boundary first, then local evidence.</p>
            <div className="quick-links">
              <a href="#city-onboarding-form" className="button-link secondary">Go to city onboarding</a>
            </div>
          </div> : null}
          {boundaryReadyCities.length ? <div className="panel-card nested-card premium-city-card">
            <div className="eyebrow">Boundary registered</div>
            <h2>Continue with local evidence</h2>
            <p>{boundaryReadyCities.map((city) => city.name).join(", ")} can already be opened on the map. Thermal evidence and derived analysis remain visibly staged until their provenance and quality checks pass.</p>
            <div className="quick-links">
              <Link to="/cities/$cityId" params={{ cityId: boundaryReadyCities[0].id }} className="button-link secondary">Open boundary map</Link>
            </div>
          </div> : null}
        </div>
        <details className="city-secondary-actions" style={{ marginTop: 14 }}>
          <summary>What makes a city research-ready?</summary>
          <ul className="bullet-list">
            <li>A clean municipal boundary (GeoJSON Feature or FeatureCollection).</li>
            <li>Clear study-area and thermal-source context.</li>
            <li>Derived spectral overlays such as bottlenecks and cooling gaps.</li>
            <li>Downloadable artifacts and provenance people can trust.</li>
          </ul>
        </details>
      </article>

      <article className="panel-card premium-section-card city-starter-section">
        <div className="city-starter-heading">
          <div>
            <div className="eyebrow">Preconfigured city starters</div>
            <h2>Start with a city, not a blank form.</h2>
            <p>Choose a starter to preload its identity, regional context, and a transparent readiness path. The only required local input is a valid boundary GeoJSON; everything else stays visibly staged until it is supplied and reviewed.</p>
          </div>
          <a href="https://aartisr.github.io/urban-heat-democratization/wiki/civic-guide/" target="_blank" rel="noreferrer">New to the workspace? Read the civic guide ↗</a>
        </div>
        <div className="city-starter-grid">
          {uploadFirstCities.map((city) => (
            <section key={city.id} className="city-starter-card">
              <h3>{city.name} starter</h3>
              <p>{city.description}</p>
              <p className="muted">Use the shared onboarding flow to validate the boundary and register local evidence.</p>
              <button className="button-link button-link-secondary" type="button" onClick={() => beginStarter(city.id)}>Use this starter</button>
            </section>
          ))}
        </div>
        <p className="city-starter-boundary"><strong>Honest boundary:</strong> starters reduce repeated setup; they do not claim that a local heat analysis, local thermal layer, or intervention result already exists.</p>
      </article>

      {activeOnboardingCityId ? (
        <CityOnboardingPipeline cityId={activeOnboardingCityId} />
      ) : (
        <section className="city-onboarding-pipeline city-onboarding-pipeline-empty" aria-labelledby="onboarding-pipeline-title">
          <div className="eyebrow">Guided onboarding journey</div>
          <h2 id="onboarding-pipeline-title">Your city’s verification path appears here</h2>
          <p className="muted">Choose Chicago, another starter, or enter any city above. After you save it, this same pipeline will follow that city through boundary, evidence, spectral, action-readiness, and release checks.</p>
        </section>
      )}

      <div className="panel-grid two-col">
        <CityOnboardingForm
          cities={catalogCities}
          selectedCityId={activeOnboardingCityId}
          onCitySelected={setActiveOnboardingCityId}
          onSaved={setActiveOnboardingCityId}
        />

      <article className="panel-card premium-section-card">
        <h2>City catalog</h2>
        <div className="table-shell">
            <table>
              <thead>
                {table.getHeaderGroups().map((headerGroup) => (
                  <tr key={headerGroup.id}>
                    {headerGroup.headers.map((header) => (
                      <th key={header.id}>{header.isPlaceholder ? null : header.column.columnDef.header as string}</th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.map((row) => (
                  <tr key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id}>{cell.renderValue() as React.ReactNode}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>
  );
}
