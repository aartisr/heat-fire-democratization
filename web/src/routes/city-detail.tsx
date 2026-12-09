import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";

import "../styles/city-detail.css";

import { artifactDownloadUrl, getCity, getCityDataRegistration, getCityExperience, getCityLiveThermal, getCityMap, getCityOnboardingContract, getCityReadiness, getCitySpectral, getCityTrustAudit, getRobustnessLab, listRuns, listScenarios, queueRun, registerCityData, uploadCityData } from "../lib/api";
import { CityAtlasShell } from "../components/city-atlas-shell";
import { CityDetailSectionGrid } from "../components/city-detail-section-grid";
import { CityEvidenceLedger } from "../components/city-evidence-ledger";
import { CityExperienceNavigation } from "../components/city-experience-navigation";
import { CityGuidedEvidenceBrief } from "../components/city-guided-evidence-brief";
import { CityIntelligenceOverview } from "../components/city-intelligence-overview";
import { CityScienceSpotlight } from "../components/city-science-spotlight";
import { buildCityDetailViewConfig, buildRegistrationStatusCards } from "../lib/city-detail-config";
import { captureAnalyticsEvent } from "../lib/analytics";
import { normalizeCityKey } from "../lib/study-city";
import type { CityDataUploadRole } from "../lib/types";
import { isCityBundled } from "../lib/city-readiness";

const DATA_UPLOAD_FIELDS: Array<{ role: CityDataUploadRole; label: string; pathKey: "thermalInputsPath" | "artifactBundlePath" | "bottleneckOverlayPath" | "coolingOverlayPath"; registeredKey: "thermalInputsRegistered" | "artifactBundleRegistered" | "bottleneckOverlayRegistered" | "coolingOverlayRegistered"; accept: string; description: string }> = [
  { role: "thermalInputs", label: "Thermal and land-cover inputs", pathKey: "thermalInputsPath", registeredKey: "thermalInputsRegistered", accept: ".json,.csv,application/json,text/csv", description: "Validated JSON or CSV metadata/input inventory." },
  { role: "artifactBundle", label: "Local artifact bundle", pathKey: "artifactBundlePath", registeredKey: "artifactBundleRegistered", accept: ".json,application/json", description: "Package manifest or artifact bundle metadata." },
  { role: "bottleneckOverlay", label: "Bottleneck overlay", pathKey: "bottleneckOverlayPath", registeredKey: "bottleneckOverlayRegistered", accept: ".geojson,.json,application/geo+json,application/json", description: "GeoJSON Feature or FeatureCollection." },
  { role: "coolingOverlay", label: "Cooling-access overlay", pathKey: "coolingOverlayPath", registeredKey: "coolingOverlayRegistered", accept: ".geojson,.json,application/geo+json,application/json", description: "GeoJSON Feature or FeatureCollection." },
];

export function CityDetailPage() {
  const { cityId: rawCityId } = useParams({ from: "/cities/$cityId" });
  const cityId = normalizeCityKey(rawCityId);
  const { view: requestedView } = useSearch({ from: "/cities/$cityId" });
  const view = requestedView ?? "read";
  const navigate = useNavigate({ from: "/cities/$cityId" });
  const queryClient = useQueryClient();
  const [registrationMessage, setRegistrationMessage] = useState<string | null>(null);
  const [registrationMessageTone, setRegistrationMessageTone] = useState<"neutral" | "caution">("neutral");
  const [uploadingRole, setUploadingRole] = useState<CityDataUploadRole | null>(null);
  const [atlasActivated, setAtlasActivated] = useState(view === "explore");
  const [dataRegistration, setDataRegistration] = useState({
    thermalInputsRegistered: false,
    artifactBundleRegistered: false,
    bottleneckOverlayRegistered: false,
    coolingOverlayRegistered: false,
    thermalInputsPath: "",
    artifactBundlePath: "",
    bottleneckOverlayPath: "",
    coolingOverlayPath: "",
  });
  const cityQuery = useQuery({ queryKey: ["city", cityId], queryFn: ({ signal }) => getCity(cityId, signal), staleTime: 5 * 60_000 });
  const cityExperienceQuery = useQuery({ queryKey: ["city-experience", cityId], queryFn: ({ signal }) => getCityExperience(cityId, signal), staleTime: 5 * 60_000 });
  const cityOnboardingQuery = useQuery({ queryKey: ["city-onboarding-contract", cityId], queryFn: ({ signal }) => getCityOnboardingContract(cityId, signal), staleTime: 2 * 60_000 });
  const cityLiveThermalQuery = useQuery({
    queryKey: ["city-live-thermal", cityId],
    queryFn: ({ signal }) => getCityLiveThermal(cityId, signal),
    // Live metadata is only useful while the atlas or audit is visible. Do not
    // compete with the first contentful render on the read view.
    enabled: view === "explore" || view === "audit",
    staleTime: 60_000,
    refetchInterval: (query) => {
      const payload = query.state.data;
      if (!payload?.autoRefreshEnabled) {
        return 30000;
      }
      const interval = payload.refreshIntervalSec ?? 900;
      return Math.max(30000, interval * 1000);
    },
  });
  const cityMapQuery = useQuery({
    queryKey: ["city-map", cityId],
    queryFn: ({ signal }) => getCityMap(cityId, signal),
    enabled: atlasActivated || view === "audit",
    staleTime: 2 * 60_000,
    refetchInterval: (query) => {
      const payload = query.state.data;
      if (!payload?.liveThermalAdapter?.autoRefreshEnabled) {
        return false;
      }
      const interval = payload.liveThermalAdapter.refreshIntervalSec ?? 900;
      return Math.max(30000, interval * 1000);
    },
  });
  const cityReadinessQuery = useQuery({ queryKey: ["city-readiness", cityId], queryFn: ({ signal }) => getCityReadiness(cityId, signal), staleTime: 2 * 60_000 });
  const cityTrustAuditQuery = useQuery({
    queryKey: ["city-trust-audit", cityId],
    queryFn: ({ signal }) => getCityTrustAudit(cityId, signal),
    enabled: view === "explore" || view === "audit",
    staleTime: 2 * 60_000,
  });
  const cityIsBundled = isCityBundled(cityQuery.data);
  const cityDataRegistrationQuery = useQuery({
    queryKey: ["city-data-registration", cityId],
    queryFn: ({ signal }) => getCityDataRegistration(cityId, signal),
    enabled: !cityIsBundled,
  });
  useEffect(() => {
    const saved = cityDataRegistrationQuery.data;
    if (!saved) return;
    setDataRegistration({
      thermalInputsRegistered: saved.thermalInputsRegistered,
      artifactBundleRegistered: saved.artifactBundleRegistered,
      bottleneckOverlayRegistered: saved.bottleneckOverlayRegistered,
      coolingOverlayRegistered: saved.coolingOverlayRegistered,
      thermalInputsPath: saved.thermalInputsPath ?? "",
      artifactBundlePath: saved.artifactBundlePath ?? "",
      bottleneckOverlayPath: saved.bottleneckOverlayPath ?? "",
      coolingOverlayPath: saved.coolingOverlayPath ?? "",
    });
  }, [cityDataRegistrationQuery.data]);
  const citySpectralQuery = useQuery({ queryKey: ["city-spectral", cityId], queryFn: ({ signal }) => getCitySpectral(cityId, signal), staleTime: 2 * 60_000 });
  const robustnessQuery = useQuery({ queryKey: ["robustness-lab"], queryFn: getRobustnessLab, enabled: view === "audit", staleTime: 5 * 60_000 });
  const runsQuery = useQuery({ queryKey: ["runs", cityId], queryFn: ({ signal }) => listRuns(cityId, signal), enabled: view === "read", staleTime: 60_000 });
  const scenariosQuery = useQuery({ queryKey: ["scenarios", cityId], queryFn: ({ signal }) => listScenarios(cityId, signal), enabled: view === "read" || view === "explore", staleTime: 60_000 });
  const queueRunMutation = useMutation({
    mutationFn: () => queueRun(cityId, cityExperienceQuery.data?.defaultRunScenario ?? "Baseline heat atlas"),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["runs", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-trust-audit", cityId] });
    },
  });
  const registerDataMutation = useMutation({
    mutationFn: () => registerCityData(cityId, dataRegistration),
    onSuccess: async () => {
      setRegistrationMessageTone("neutral");
      setRegistrationMessage("Saved local data registration for this city.");
      await queryClient.invalidateQueries({ queryKey: ["city", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-readiness", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["planner-validation", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-data-registration", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-trust-audit", cityId] });
    },
    onError: () => {
      setRegistrationMessageTone("caution");
      setRegistrationMessage("The registration was not saved. Check the fields and try again.");
    },
  });
  const uploadDataFile = async (role: CityDataUploadRole, file: File | undefined) => {
    if (!file) return;
    try {
      setUploadingRole(role);
      setRegistrationMessage(null);
      await uploadCityData(cityId, role, file.name, await file.text());
      setRegistrationMessageTone("neutral");
      setRegistrationMessage(`${file.name} uploaded and validated. The onboarding gates were refreshed.`);
      await queryClient.invalidateQueries({ queryKey: ["city-data-registration", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-onboarding-contract", cityId] });
      await queryClient.invalidateQueries({ queryKey: ["city-readiness", cityId] });
    } catch (error) {
      setRegistrationMessageTone("caution");
      setRegistrationMessage(error instanceof Error ? error.message : "Upload failed.");
    } finally {
      setUploadingRole(null);
    }
  };
  const heatZones = Array.isArray(cityMapQuery.data?.heatZones) ? cityMapQuery.data.heatZones : [];
  const accessZones = Array.isArray(cityMapQuery.data?.accessZones) ? cityMapQuery.data.accessZones : [];
  const cityMapStats = cityMapQuery.data ? {
    heatZones: heatZones.length,
    accessZones: accessZones.length,
    highHeatZones: heatZones.filter((zone) => zone.scoreClass?.toLowerCase() === "high").length,
    highAccessZones: accessZones.filter((zone) => zone.scoreClass?.toLowerCase() === "high").length,
  } : null;
  const cityName = cityQuery.data?.name ?? cityExperienceQuery.data?.cityName ?? cityId;
  const detailConfig = buildCityDetailViewConfig({
    cityId,
    cityName,
    cityProfile: cityQuery.data,
    cityExperience: cityExperienceQuery.data,
    cityOnboarding: cityOnboardingQuery.data,
    cityMap: cityMapQuery.data,
    liveThermalAdapter: cityLiveThermalQuery.data,
    citySpectral: citySpectralQuery.data,
    cityReadiness: cityReadinessQuery.data,
    robustness: robustnessQuery.data,
    trustAudit: cityTrustAuditQuery.data,
    scenarios: scenariosQuery.data,
    runs: runsQuery.data,
    mapStats: cityMapStats,
  });
  const registrationStatusCards = buildRegistrationStatusCards(cityDataRegistrationQuery.data);

  const openAtlas = () => {
    setAtlasActivated(true);
    void navigate({
      to: "/cities/$cityId",
      params: { cityId },
      search: { view: "explore" },
      hash: "city-atlas",
    });
  };

  useEffect(() => {
    if (!cityDataRegistrationQuery.data) {
      return;
    }
    setDataRegistration({
      thermalInputsRegistered: cityDataRegistrationQuery.data.thermalInputsRegistered,
      artifactBundleRegistered: cityDataRegistrationQuery.data.artifactBundleRegistered,
      bottleneckOverlayRegistered: cityDataRegistrationQuery.data.bottleneckOverlayRegistered,
      coolingOverlayRegistered: cityDataRegistrationQuery.data.coolingOverlayRegistered,
      thermalInputsPath: cityDataRegistrationQuery.data.thermalInputsPath ?? "",
      artifactBundlePath: cityDataRegistrationQuery.data.artifactBundlePath ?? "",
      bottleneckOverlayPath: cityDataRegistrationQuery.data.bottleneckOverlayPath ?? "",
      coolingOverlayPath: cityDataRegistrationQuery.data.coolingOverlayPath ?? "",
    });
  }, [cityDataRegistrationQuery.data]);

  useEffect(() => {
    if (view === "explore") {
      setAtlasActivated(true);
    }
  }, [view]);

  useEffect(() => {
    captureAnalyticsEvent("city_evidence_view_opened", { view });
  }, [view]);

  return (
    <section className="page-stack city-detail-page">
      <CityIntelligenceOverview
        {...detailConfig.overview}
        onOpenAtlas={detailConfig.presentation.canOpenAtlas ? openAtlas : undefined}
        showJourney={false}
      />

      <CityExperienceNavigation
        cityId={cityId}
        cityName={cityName}
        view={view}
        isBundled={cityIsBundled}
        presentation={detailConfig.presentation}
      />

      {view === "read" ? (
        <>
          <CityGuidedEvidenceBrief
            cityName={cityName}
            readinessLabel={cityReadinessQuery.data?.readinessLabel}
            spectral={citySpectralQuery.data}
            presentation={detailConfig.presentation}
            scenarioSearch={detailConfig.scenarioSearch}
            onOpenAtlas={openAtlas}
          />

          <CityDetailSectionGrid
            title="City snapshot and next steps"
            cards={detailConfig.sections.snapshotCards.map((card, index) => (
              index === 1
                ? {
                    ...card,
                    children: (
                      <div className="quick-links">
                        {detailConfig.presentation.canPlanScenarios ? <Link to="/scenarios" search={detailConfig.scenarioSearch} preload="intent" className="button-link">Build a what-if</Link> : null}
                        <details className="city-secondary-actions">
                          <summary>More ways to work with this city</summary>
                          <div className="quick-links">
                            <Link to="/exports" preload="intent" className="button-link secondary">Export evidence</Link>
                            <Link to="/address-plan" preload="intent" className="button-link secondary">Start a cooling plan</Link>
                            <Link to="/runs" preload="intent" className="button-link secondary">Inspect runs</Link>
                            <Link to="/cities" preload="intent" className="button-link secondary">Back to cities</Link>
                            <button className="button-link secondary" type="button" onClick={() => queueRunMutation.mutate()} disabled={queueRunMutation.isPending}>
                              {queueRunMutation.isPending ? "Queuing…" : "Queue a baseline run"}
                            </button>
                            {queueRunMutation.isError ? (
                              <p className="inline-operation-note is-caution">The run was not queued. You can retry here.</p>
                            ) : null}
                          </div>
                        </details>
                      </div>
                    ),
                  }
                : card
            ))}
          />

          <details className="panel-card premium-section-card city-secondary-section">
            <summary className="premium-summary">Planning readiness and data requirements</summary>
            <CityDetailSectionGrid
              title="Planning readiness"
              description={cityReadinessQuery.data?.narrative ?? "This panel checks whether the city is ready for bundled study, upload-first onboarding, or only partial scenario planning."}
              cards={detailConfig.sections.readinessCards}
            />
          </details>

          {!cityIsBundled ? (
            <article id="city-data-registration" className="panel-card premium-section-card premium-city-data-card">
              <h2>Register local data readiness</h2>
              <p className="muted">Use this when an uploaded city has real local thermal inputs or derived overlays, so planner validation can reflect actual progress instead of only boundary presence.</p>
              <div className="panel-grid two-col">
                {DATA_UPLOAD_FIELDS.map((field) => (
                  <label key={field.role} className="plan-card-mini premium-detail-card">
                    <input type="checkbox" checked={dataRegistration[field.registeredKey]} onChange={(event) => setDataRegistration((prev) => ({ ...prev, [field.registeredKey]: event.target.checked }))} />
                    <strong>{field.label}</strong>
                    <span className="muted">{field.description}</span>
                    <input type="file" accept={field.accept} onChange={(event) => { void uploadDataFile(field.role, event.target.files?.[0]); event.currentTarget.value = ""; }} disabled={uploadingRole !== null} />
                    <input value={dataRegistration[field.pathKey]} onChange={(event) => setDataRegistration((prev) => ({ ...prev, [field.pathKey]: event.target.value }))} placeholder="Optional repository path" />
                  </label>
                ))}
              </div>
              <div className="quick-links"><button className="button-link" type="button" onClick={() => registerDataMutation.mutate()} disabled={registerDataMutation.isPending}>{registerDataMutation.isPending ? "Saving..." : "Save data registration"}</button></div>
              {registrationMessage ? <p className={`inline-operation-note ${registrationMessageTone === "caution" ? "is-caution" : ""}`} role="status">{registrationMessage}</p> : null}
              {registrationStatusCards.length ? <CityDetailSectionGrid title="Registered local data status" cards={registrationStatusCards} /> : null}
            </article>
          ) : null}

          {Array.isArray(cityExperienceQuery.data?.studyCards) && cityExperienceQuery.data.studyCards.length ? (
            <details className="panel-card premium-section-card city-secondary-section">
              <summary className="premium-summary">Study workflow, downloads, and run history</summary>
              <CityDetailSectionGrid title={`${cityExperienceQuery.data.cityName} guided study workflow`} description={cityExperienceQuery.data.summary} cards={detailConfig.sections.workflowCards} actions={<>{cityExperienceQuery.data.studyGuideArtifactId ? <a href={artifactDownloadUrl(cityExperienceQuery.data.studyGuideArtifactId)} className="button-link">Open study guide</a> : null}<Link to="/scenarios" search={detailConfig.scenarioSearch} className="button-link secondary">Open scenarios</Link><Link to="/runs" className="button-link secondary">Open runs</Link></>} />
            </details>
          ) : null}
        </>
      ) : null}

      {view === "explore" ? (
        <CityAtlasShell
          cityName={cityName}
          data={cityMapQuery.data}
          scenarios={scenariosQuery.data}
          loading={cityMapQuery.isLoading}
          error={cityMapQuery.error}
          summary={detailConfig.presentation.hasReleasedEvidence
            ? cityMapQuery.data?.narrative ?? citySpectralQuery.data?.summary ?? detailConfig.presentation.atlasSummary
            : detailConfig.presentation.atlasSummary}
          title={detailConfig.presentation.atlasTitle}
          readyTitle={detailConfig.presentation.atlasReadyTitle}
          readyBody={detailConfig.presentation.atlasReadyBody}
          emptyMessage={detailConfig.presentation.emptyAtlasMessage}
          onActivate={() => setAtlasActivated(true)}
          forceActivated={atlasActivated}
          onRetry={() => {
            void cityMapQuery.refetch();
          }}
          onMapRefresh={() => {
            void cityMapQuery.refetch();
            void cityLiveThermalQuery.refetch();
            void cityTrustAuditQuery.refetch();
          }}
        />
      ) : null}

      {view === "audit" ? (
        <>
          <CityEvidenceLedger cityName={cityName} data={cityMapQuery.data} loading={cityMapQuery.isLoading} />
          <CityScienceSpotlight cityName={cityName} spectral={citySpectralQuery.data} robustness={robustnessQuery.data} trustAudit={cityTrustAuditQuery.data} />
          {cityMapQuery.data ? (
        <div id="evidence" tabIndex={-1}>
          <CityDetailSectionGrid
            title="Evidence and honesty"
            description="This page distinguishes what is observed, what is derived by the spectral workflow, and what is still simplified for planning use."
            cards={detailConfig.sections.evidenceCards}
          />
        </div>
          ) : <p className="panel-card muted">Loading the city evidence ledger…</p>}
          <details className="panel-card premium-section-card">
            <summary className="premium-summary">Planning robustness context</summary>
            <div className="premium-details-stack"><CityDetailSectionGrid title="Planning robustness context" description="These scenario metrics are paired with the bundled thermal-graph reference, but they remain a teaching and decision-framing aid—not a city-specific resilience estimate." cards={detailConfig.sections.robustnessCards} /></div>
          </details>
          <details className="panel-card premium-section-card">
            <summary className="premium-summary">Validation and reproducibility audit</summary>
            <div className="premium-details-stack"><CityDetailSectionGrid title="Validation and reproducibility audit" description="This trust layer shows the benchmark protocol, manifest, and provenance checks that keep the city story inspectable." cards={detailConfig.sections.trustCards} /></div>
          </details>
        </>
      ) : null}
    </section>
  );
}
