import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { getCityTrustAudit, getHeatSinkAnalysis, heatSinkAnalysisQueryKey } from "../lib/api";
import OsmPlayground from "./OsmPlayground";
import SensorValidationBench from "./SensorValidationBench";
import SpectralGraphFilter from "./SpectralGraphFilter";
import GrantPdfGenerator from "./GrantPdfGenerator";
import MultilingualLocalization from "./MultilingualLocalization";
import GisApiPlayground from "./GisApiPlayground";
import PullRequestSuite from "./PullRequestSuite";
import { CoolingInterventionsGallery } from "./CoolingInterventionsGallery";
import HeatSinkAnalysis from "./HeatSinkAnalysis";
import CheegerSpectralWorkbench from "./CheegerSpectralWorkbench";

type SuiteStage = "all" | "topology" | "physics" | "action";

type SuiteTool = {
  id: string;
  number: string;
  stage: Exclude<SuiteStage, "all">;
  title: string;
  outcome: string;
  description: string;
  detail: string;
};

const suiteTools: SuiteTool[] = [
  { id: "city-input", number: "01", stage: "topology", title: "Import a city map", outcome: "Overpass QL, OSMnx, and λ₂ spectrum synthesis.", description: "Build Overpass and Python OSMnx boundary queries while inspecting normalized Laplacian eigenvalue gaps and Cheeger bounds.", detail: "Overpass QL · λ₁–λ₈ spectrum · Cheeger bracket" },
  { id: "ground-truth", number: "02", stage: "topology", title: "Validate with sensors", outcome: "OLS regression, R², residuals, and CSV import.", description: "Fit ordinary least squares between observed station transects and modeled spectral stress or import field CSV sweeps.", detail: "OLS fit · t-stat / p-value · CSV transect import" },
  { id: "connected-geography", number: "03", stage: "topology", title: "Test complex geography", outcome: "Live Jacobi eigensolver for coastal/island graphs.", description: "Compare naive global normalization against block-aware Laplacians to stop sparse ferry links from distorting inland bottlenecks.", detail: "Jacobi eigensolver · block Laplacian · γ bridge weight" },
  { id: "heat-sink", number: "09", stage: "physics", title: "Heat-Sink Analysis", outcome: "Pinpoint high-leverage passive cooling zones.", description: "Inspect 117-cell Laplacian heat-kernel diffusion and Fiedler centrality across Boston to rank passive cooling corridors.", detail: "Heat-kernel diffusion · Fiedler leverage · heatmap overlay" },
  { id: "cheeger-geometry", number: "10", stage: "physics", title: "Cheeger Spectral Geometry", outcome: "Visualize Fiedler embeddings and bottleneck cuts.", description: "Render spectral graph geometry with D3, inspect the Cheeger sweep conductance curve, and wire redundant cooling bridges.", detail: "D3 spectral embedding · Cheeger sweep · cut boundaries" },
  { id: "brief", number: "04", stage: "action", title: "Create a grant brief", outcome: "Live costed allocations for EPA/FEMA/USDA/HUD.", description: "Pull real Boston seed unit-cost allocations and heat-sink seam metrics into printable 3-page federal grant packages.", detail: "Live unit costs · HTML / Markdown / PDF export" },
  { id: "language", number: "05", stage: "action", title: "Translate the story", outcome: "Six-language equity narratives & Web Speech audio.", description: "Localize neighborhood thermal narratives, legends, and 311 safety alerts across six languages with live speech synthesis and flyers.", detail: "6 languages · Web Speech API · community flyers" },
  { id: "cooling-icons", number: "08", stage: "action", title: "Cooling intervention icons", outcome: "High-contrast vector SVG cartographic symbols.", description: "Browse, copy, and download crisp SVG symbols for urban forests, cool roofs, permeable pavement, and blue infrastructure.", detail: "Vector SVG · green roofs · canopy · albedo" },
  { id: "api", number: "06", stage: "action", title: "Publish GIS data", outcome: "Execute live queries on Express /api/v1 routes.", description: "Run real HTTP requests against the backend GeoJSON, spectral, scenario, and trust-audit endpoints with latency metrics.", detail: "Live /api/v1 fetch · GeoJSON download · Python snippet" },
  { id: "review", number: "07", stage: "action", title: "Verify provenance & patches", outcome: "SHA-256 artifact digests & scientific patch review.", description: "Audit live SHA-256 reproducibility manifests from the Boston repository alongside peer-reviewable engineering blueprints.", detail: "SHA-256 manifest · readiness gates · patch sketches" },
];

type UpgradeToTenProps = { activeTool: string; onChooseTool: (id: string) => void };

function ToolWorkspace({ toolId }: { toolId: string }) {
  switch (toolId) {
    case "city-input": return <OsmPlayground />;
    case "ground-truth": return <SensorValidationBench />;
    case "connected-geography": return <SpectralGraphFilter />;
    case "brief": return <GrantPdfGenerator />;
    case "language": return <MultilingualLocalization />;
    case "api": return <GisApiPlayground />;
    case "review": return <PullRequestSuite />;
    case "cooling-icons": return <CoolingInterventionsGallery />;
    case "heat-sink": return <HeatSinkAnalysis />;
    case "cheeger-geometry": return <CheegerSpectralWorkbench />;
    default: return null;
  }
}

export default function UpgradeToTen({ activeTool, onChooseTool }: UpgradeToTenProps) {
  const [stageFilter, setStageFilter] = useState<SuiteStage>("all");

  const heatSinkQuery = useQuery({
    queryKey: heatSinkAnalysisQueryKey({ cityId: "boston" }),
    queryFn: ({ signal }) => getHeatSinkAnalysis({ cityId: "boston" }, signal),
    staleTime: 5 * 60 * 1000,
  });

  const trustQuery = useQuery({
    queryKey: ["suite-header-trust"],
    queryFn: () => getCityTrustAudit("boston"),
    staleTime: 5 * 60 * 1000,
  });

  const selectedIndex = Math.max(0, suiteTools.findIndex((tool) => tool.id === activeTool));
  const selectedTool = suiteTools[selectedIndex] ?? suiteTools[0];
  const prevTool = suiteTools[(selectedIndex - 1 + suiteTools.length) % suiteTools.length];
  const nextTool = suiteTools[(selectedIndex + 1) % suiteTools.length];

  const visibleTools = useMemo(
    () => (stageFilter === "all" ? suiteTools : suiteTools.filter((t) => t.stage === stageFilter)),
    [stageFilter],
  );

  const selectTool = (id: string) => {
    onChooseTool(id);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tool", id);
      window.history.replaceState({}, "", url.toString());
    }
  };

  const verifiedArtifacts = (trustQuery.data?.reproducibilityManifest ?? []).filter((m) => m.exists && m.sha256).length;
  const totalArtifacts = trustQuery.data?.reproducibilityManifest.length ?? 0;

  return (
    <section className="solution-suite" aria-labelledby="solution-suite-title">
      <header className="solution-suite-hero">
        <div className="solution-suite-hero-copy">
          <p className="eyebrow">Evidence-to-Action Decision Studio · Live Scientific Workbench</p>
          <h1 id="solution-suite-title">From spectral proof<br /><em>to funded street cooling.</em></h1>
          <p>
            Ten coupled analytical benches connecting OpenStreetMap topology, OLS sensor validation, live Jacobi eigensolvers, 117-cell Boston heat-sink diffusion, federal grant allocations, multilingual flyers, and SHA-256 provenance verification.
          </p>
          <a className="button-link" href="#solution-suite-path">Select workflow bench</a>
        </div>

        <aside className="suite-live-telemetry" aria-label="Live Boston study baseline metrics">
          <p className="eyebrow">Boston Bundled Baseline</p>
          <dl className="suite-telemetry-grid tabular-nums">
            <div>
              <dt>Study grid cells</dt>
              <dd>{heatSinkQuery.data?.summary.totalCells ?? 117}</dd>
            </div>
            <div>
              <dt>Baseline gap (λ₂)</dt>
              <dd>{heatSinkQuery.data ? heatSinkQuery.data.summary.baselineLambda2.toFixed(3) : "0.048"}</dd>
            </div>
            <div>
              <dt>Cheeger seam cells</dt>
              <dd>{heatSinkQuery.data?.summary.bridgeableCells ?? 39}</dd>
            </div>
            <div>
              <dt>SHA-256 artifacts</dt>
              <dd>{totalArtifacts ? `${verifiedArtifacts} / ${totalArtifacts}` : "Synced"}</dd>
            </div>
          </dl>
        </aside>
      </header>

      <section className="solution-suite-path surface-light" id="solution-suite-path" aria-labelledby="suite-path-title">
        <div className="suite-path-header-row">
          <div className="solution-suite-heading" style={{ marginBottom: 0 }}>
            <p className="eyebrow">End-to-end pipeline</p>
            <h2 id="suite-path-title">Choose a bench in the workflow</h2>
          </div>
          <div className="suite-stage-tabs" role="group" aria-label="Filter tools by pipeline stage">
            {([
              ["all", "All 10 benches"],
              ["topology", "Topology & Sensors"],
              ["physics", "Spectral Physics"],
              ["action", "Grants, Language & API"],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={stageFilter === key ? "is-active" : ""}
                onClick={() => setStageFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="solution-suite-tools" role="list">
          {visibleTools.map((tool) => {
            const isActive = selectedTool.id === tool.id;
            return (
              <button
                key={tool.id}
                type="button"
                className={`solution-suite-tool ${isActive ? "is-active" : ""}`}
                onClick={() => selectTool(tool.id)}
                aria-pressed={isActive}
                aria-controls="tool-workspace"
                role="listitem"
              >
                <span className="solution-suite-tool-number tabular-nums">{tool.number}</span>
                <span className="solution-suite-tool-copy">
                  <strong>{tool.title}</strong>
                  <small>{tool.outcome}</small>
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="solution-suite-workspace surface-light" id="tool-workspace" aria-label={`${selectedTool.title} workspace`}>
        <div className="solution-suite-workspace-heading">
          <div>
            <p className="eyebrow">Active Bench · {selectedTool.number} · {selectedTool.detail}</p>
            <h2>{selectedTool.title}</h2>
            <p className="muted">{selectedTool.description}</p>
          </div>
          <div className="suite-step-nav">
            <button type="button" onClick={() => selectTool(prevTool.id)}>
              ← {prevTool.number}. {prevTool.title}
            </button>
            <button type="button" onClick={() => selectTool(nextTool.id)}>
              {nextTool.number}. {nextTool.title} →
            </button>
          </div>
        </div>
        <ToolWorkspace toolId={selectedTool.id} />
      </section>
    </section>
  );
}
