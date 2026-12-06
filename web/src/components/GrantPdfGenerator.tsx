import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { getHeatSinkAnalysis, listInterventions, previewWhatIfScenario } from "../lib/api";
import "./lab-enhancements.css";

interface GrantTemplate {
  id: string;
  name: string;
  agency: string;
  maxFunding: string;
  maxBudgetUsd: number;
  focusArea: string;
  eligibilityGate: string;
}

const GRANT_TEMPLATES: GrantTemplate[] = [
  {
    id: "epa-ej",
    name: "EPA Environmental Justice Government-to-Government (EJG2G)",
    agency: "U.S. Environmental Protection Agency",
    maxFunding: "$1,000,000",
    maxBudgetUsd: 1_000_000,
    focusArea: "Climate resilience, shade corridors, and community heat equity in high-SVI census tracts",
    eligibilityGate: "Municipal agency partnered with at least one community-based organization (CBO).",
  },
  {
    id: "fema-bric",
    name: "FEMA Building Resilient Infrastructure and Communities (BRIC)",
    agency: "Department of Homeland Security / FEMA",
    maxFunding: "$2,000,000",
    maxBudgetUsd: 2_000_000,
    focusArea: "Extreme-heat hazard mitigation, cooling refuge continuity, and nature-based infrastructure",
    eligibilityGate: "Requires approved State/Local Hazard Mitigation Plan and benefit-cost narrative.",
  },
  {
    id: "usda-ucf",
    name: "USDA Urban and Community Forestry Inflation Reduction Grant",
    agency: "U.S. Forest Service",
    maxFunding: "$1,500,000",
    maxBudgetUsd: 1_500_000,
    focusArea: "Disadvantaged neighborhood canopy expansion, street tree maintenance, and shade equity",
    eligibilityGate: "Projects serving Justice40-designated disadvantaged communities qualify for cost-share waiver.",
  },
  {
    id: "hud-cdbg",
    name: "HUD CDBG-MIT Urban Heat Resilience Allocation",
    agency: "U.S. Department of Housing and Urban Development",
    maxFunding: "$3,000,000",
    maxBudgetUsd: 3_000_000,
    focusArea: "Multifamily weatherization, cool roofs, and transit-hub cooling infrastructure",
    eligibilityGate: "Minimum 70% benefit directed to Low- and Moderate-Income (LMI) service areas.",
  },
];

export default function GrantPdfGenerator() {
  const [selectedCity, setSelectedCity] = useState("Boston, MA (Roxbury, Dorchester & East Boston)");
  const [selectedGrant, setSelectedGrant] = useState<GrantTemplate>(GRANT_TEMPLATES[0]);
  const [requestedBudgetUsd, setRequestedBudgetUsd] = useState(1_000_000);
  const [activePage, setActivePage] = useState<1 | 2 | 3>(1);
  const [downloadSuccess, setDownloadSuccess] = useState<"html" | "md" | null>(null);

  const scenarioQuery = useQuery({
    queryKey: ["grant-builder-scenario", requestedBudgetUsd],
    queryFn: () => previewWhatIfScenario("boston", requestedBudgetUsd, "evidence_first"),
    staleTime: 60 * 1000,
  });

  const heatSinkQuery = useQuery({
    queryKey: ["grant-builder-heatsink"],
    queryFn: () => getHeatSinkAnalysis({ cityId: "boston" }),
    staleTime: 5 * 60 * 1000,
  });

  const interventionsQuery = useQuery({
    queryKey: ["grant-builder-interventions"],
    queryFn: () => listInterventions(),
    staleTime: 5 * 60 * 1000,
  });

  const scenario = scenarioQuery.data;
  const heatSink = heatSinkQuery.data;
  const costedActions = (scenario?.recommendedActions ?? []).filter((a) => (a.allocatedBudgetUsd ?? 0) > 0);
  const verifiedCatalogCount = (interventionsQuery.data ?? []).filter((i) => i.costStatus === "verified_unit_cost").length;

  const buildBriefMarkdown = () => {
    const lines = [
      `# ${selectedGrant.name} — Capital & Equity Brief Draft`,
      "",
      `- **Target Jurisdiction:** ${selectedCity}`,
      `- **Granting Agency:** ${selectedGrant.agency} (Ceiling: ${selectedGrant.maxFunding})`,
      `- **Requested Allocation:** $${requestedBudgetUsd.toLocaleString()}`,
      `- **Boston Bundled Baseline Context:** ${heatSink?.summary.totalCells ?? 117} study cells · ${heatSink?.summary.bridgeableCells ?? 39} Cheeger bottleneck seams · Baseline λ₂ = ${heatSink?.summary.baselineLambda2?.toFixed(3) ?? "0.048"}`,
      "",
      "## 1. Evidence-First Program Allocation (Seed Unit Costs)",
      ...(costedActions.length
        ? costedActions.map(
            (a) =>
              `- **${a.name}** (${a.category}): $${(a.allocatedBudgetUsd ?? 0).toLocaleString()} allocated · ${a.targetQuantity ?? "—"} ${a.measurementUnit ?? "units"} · ${a.allocationBasis}`,
          )
        : ["- Scenario allocation loading from catalog."]),
      "",
      "## 2. Eligibility & Community Governance Gate",
      `- **Program Gate:** ${selectedGrant.eligibilityGate}`,
      "- **Evidence Boundary:** Study-grid spectral priorities screen candidate corridors only. Local engineering inspection, procurement bids, and community partner sign-off remain required before grant submission.",
    ];
    return lines.join("\n");
  };

  const handleDownloadHtml = () => {
    const rowsHtml = costedActions
      .map(
        (a) =>
          `<tr><td><strong>${a.name}</strong></td><td>${a.category}</td><td>${a.costStatus}</td><td style="text-align:right">$${(a.allocatedBudgetUsd ?? 0).toLocaleString()}</td></tr>`,
      )
      .join("");

    const htmlContent = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${selectedGrant.name} - Policy Brief Draft - ${selectedCity}</title>
    <style>
      body { font-family: "Avenir Next", Helvetica, Arial, sans-serif; color: #102033; line-height: 1.55; margin: 0; padding: 32px; background: #fff; }
      .page { max-width: 820px; margin: 0 auto; padding: 36px; border: 1px solid #cbd5e1; }
      .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0b625b; padding-bottom: 14px; margin-bottom: 24px; }
      .title { font-size: 20px; font-weight: 800; color: #0b625b; margin: 4px 0 0; }
      .agency { font-size: 11px; color: #526b78; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
      h2 { font-size: 14px; color: #102033; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
      p, td, th { font-size: 12.5px; color: #334155; }
      .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 16px 0; }
      .card { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px; }
      .stat-val { font-size: 18px; font-weight: 800; color: #0b625b; }
      .stat-label { font-size: 10px; color: #526b78; text-transform: uppercase; font-weight: 700; }
      table { width: 100%; border-collapse: collapse; margin-top: 10px; }
      th, td { padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; }
      .footer { margin-top: 28px; padding-top: 10px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #64748b; display: flex; justify-content: space-between; }
    </style>
  </head>
  <body>
    <div class="page">
      <div class="header">
        <div>
          <div class="agency">${selectedGrant.agency}</div>
          <h1 class="title">${selectedGrant.name}</h1>
        </div>
        <span style="font-size:11px;font-weight:700;color:#0b625b;">DRAFT FOR LOCAL REVIEW</span>
      </div>
      <h2>1. Jurisdiction &amp; Baseline Evidence</h2>
      <p><strong>Jurisdiction:</strong> ${selectedCity}</p>
      <p><strong>Program Focus:</strong> ${selectedGrant.focusArea}</p>
      <div class="grid">
        <div class="card"><div class="stat-label">Requested Allocation</div><div class="stat-val">$${requestedBudgetUsd.toLocaleString()}</div></div>
        <div class="card"><div class="stat-label">Study Grid Seams</div><div class="stat-val">${heatSink?.summary.bridgeableCells ?? 39} / ${heatSink?.summary.totalCells ?? 117} cells</div></div>
        <div class="card"><div class="stat-label">Allocated Coverage</div><div class="stat-val">${scenario ? `${(scenario.allocationSummary.allocationCoveragePct * 100).toFixed(1)}%` : "—"}</div></div>
      </div>
      <h2>2. Seed Unit-Cost Allocation Breakdown</h2>
      <table>
        <thead><tr><th>Program</th><th>Category</th><th>Cost Evidence</th><th style="text-align:right">Allocated</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <h2>3. Eligibility &amp; Provenance Caveats</h2>
      <p><strong>Grant Gate:</strong> ${selectedGrant.eligibilityGate}</p>
      <p>Seed unit costs anchor exploratory sizing across ${verifiedCatalogCount} cataloged rows; city procurement quotes, engineering audits, and resident consultation are required before formal filing.</p>
      <div class="footer">
        <span>Urban Heat Democratization · Evidence-to-Action Brief</span>
        <span>Generated ${new Date().toLocaleDateString()}</span>
      </div>
    </div>
  </body>
</html>`;

    const blob = new Blob([htmlContent], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `grant_policy_brief_${selectedGrant.id}.html`;
    anchor.click();
    URL.revokeObjectURL(url);
    setDownloadSuccess("html");
    setTimeout(() => setDownloadSuccess(null), 2200);
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([buildBriefMarkdown()], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `grant_policy_brief_${selectedGrant.id}.md`;
    anchor.click();
    URL.revokeObjectURL(url);
    setDownloadSuccess("md");
    setTimeout(() => setDownloadSuccess(null), 2200);
  };

  return (
    <section className="suite-tool-card" aria-label="Grant policy brief builder">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 04 · Live Cost-Catalog &amp; Grant Brief Studio</span>
          <h3>Federal Grant &amp; Municipal Capital Package Generator</h3>
          <p className="suite-tool-subtitle">
            Connect live Boston unit-cost intervention allocations and 117-cell Cheeger seam counts directly into federal grant justification pages (EPA EJG2G, FEMA BRIC, USDA UCF, HUD CDBG-MIT).
          </p>
        </div>
        <span className="suite-status-tag">
          {scenarioQuery.data ? `${verifiedCatalogCount} verified unit-cost rows synced` : "Loading cost catalog…"}
        </span>
      </div>

      <div className="suite-tool-controls">
        <label className="suite-tool-field">
          <span>Target Municipality &amp; Corridor</span>
          <select value={selectedCity} onChange={(e) => setSelectedCity(e.target.value)}>
            <option value="Boston, MA (Roxbury, Dorchester & East Boston)">Boston, MA (Roxbury, Dorchester &amp; East Boston)</option>
            <option value="Boston, MA (Mattapan & Blue Hill Corridor)">Boston, MA (Mattapan &amp; Blue Hill Corridor)</option>
            <option value="Boston, MA (Chinatown & South End)">Boston, MA (Chinatown &amp; South End)</option>
            <option value="Greater Boston Regional Coalition (Chelsea / Revere)">Greater Boston Regional Coalition (Chelsea / Revere)</option>
          </select>
        </label>

        <label className="suite-tool-field">
          <span>Federal Grant Program</span>
          <select
            value={selectedGrant.id}
            onChange={(e) => {
              const found = GRANT_TEMPLATES.find((t) => t.id === e.target.value);
              if (found) {
                setSelectedGrant(found);
                setRequestedBudgetUsd(Math.min(requestedBudgetUsd, found.maxBudgetUsd));
              }
            }}
          >
            {GRANT_TEMPLATES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.maxFunding})
              </option>
            ))}
          </select>
        </label>

        <label className="suite-tool-field">
          <span>
            Requested Budget: <strong className="tabular-nums">${requestedBudgetUsd.toLocaleString()}</strong>
          </span>
          <input
            type="range"
            min={250_000}
            max={selectedGrant.maxBudgetUsd}
            step={50_000}
            value={requestedBudgetUsd}
            onChange={(e) => setRequestedBudgetUsd(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="suite-tool-actions">
        <button type="button" onClick={handleDownloadHtml} className="button-link">
          <span>{downloadSuccess === "html" ? "Downloaded HTML Brief" : "Download HTML Policy Brief"}</span>
        </button>
        <button type="button" onClick={handleDownloadMarkdown} className="button-link secondary">
          <span>{downloadSuccess === "md" ? "Downloaded Markdown" : "Download Markdown (.md)"}</span>
        </button>
        <button type="button" onClick={() => window.print()} className="suite-tool-option-btn">
          <span>Print / Save as PDF</span>
        </button>
      </div>

      <div className="suite-tool-brief-preview">
        <div className="spectral-panel-head">
          <div>
            <span className="eyebrow">{selectedGrant.agency}</span>
            <h3 style={{ margin: "2px 0 0" }}>3-Page Executive Grant Preview</h3>
          </div>
          <div className="spectral-mode-switch" role="tablist" aria-label="Brief pages">
            {([1, 2, 3] as const).map((pageNum) => (
              <button
                key={pageNum}
                type="button"
                role="tab"
                aria-selected={activePage === pageNum}
                onClick={() => setActivePage(pageNum)}
                className={`spectral-mode-btn ${activePage === pageNum ? "is-active" : ""}`}
              >
                Page {pageNum}
              </button>
            ))}
          </div>
        </div>

        {activePage === 1 ? (
          <div className="suite-tool-brief-page">
            <span className="eyebrow">Page 1 · Executive Summary &amp; Live Study Metrics</span>
            <h4 style={{ margin: 0 }}>{selectedGrant.name}</h4>
            <p className="spectral-panel-note">{selectedGrant.focusArea}</p>
            <div className="suite-tool-stats tabular-nums">
              <div className="suite-tool-stat">
                <span className="suite-tool-stat-label">Requested Allocation</span>
                <span className="suite-tool-stat-value">${requestedBudgetUsd.toLocaleString()}</span>
                <span className="suite-tool-stat-note">Program cap: {selectedGrant.maxFunding}</span>
              </div>
              <div className="suite-tool-stat">
                <span className="suite-tool-stat-label">Study Grid Seams</span>
                <span className="suite-tool-stat-value">
                  {heatSink ? `${heatSink.summary.bridgeableCells} / ${heatSink.summary.totalCells}` : "39 / 117"}
                </span>
                <span className="suite-tool-stat-note">Cheeger boundary priority cells</span>
              </div>
              <div className="suite-tool-stat">
                <span className="suite-tool-stat-label">Scenario Allocation</span>
                <span className="suite-tool-stat-value">
                  {scenario ? `${(scenario.allocationSummary.allocationCoveragePct * 100).toFixed(1)}%` : "—"}
                </span>
                <span className="suite-tool-stat-note">{scenario?.evidenceSummary.readinessLabel ?? "Evidence-first mode"}</span>
              </div>
            </div>
          </div>
        ) : null}

        {activePage === 2 ? (
          <div className="suite-tool-brief-page">
            <span className="eyebrow">Page 2 · Live Seed Unit-Cost Line Items</span>
            <h4 style={{ margin: 0 }}>Programmatic Allocation for {selectedCity}</h4>
            <div className="suite-tool-table-wrap">
              <table className="suite-tool-table tabular-nums">
                <thead>
                  <tr>
                    <th>Intervention Program</th>
                    <th>Category</th>
                    <th>Evidence Basis</th>
                    <th>Allocated Budget</th>
                  </tr>
                </thead>
                <tbody>
                  {costedActions.map((action) => (
                    <tr key={action.interventionId}>
                      <td>
                        <strong>{action.name}</strong>
                        <div className="suite-tool-option-meta">{action.rationale}</div>
                      </td>
                      <td>{action.category}</td>
                      <td>{action.costStatus.replace(/_/g, " ")}</td>
                      <td><strong>${(action.allocatedBudgetUsd ?? 0).toLocaleString()}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {activePage === 3 ? (
          <div className="suite-tool-brief-page">
            <span className="eyebrow">Page 3 · Eligibility Gate &amp; Scientific Honesty</span>
            <h4 style={{ margin: 0 }}>Compliance Checklist &amp; Procurement Disclaimer</h4>
            <div className="suite-tool-kv-list">
              <div className="suite-tool-kv-row">
                <span>Grant Eligibility Gate</span>
                <strong>{selectedGrant.eligibilityGate}</strong>
              </div>
              <div className="suite-tool-kv-row">
                <span>Spectral &amp; SVI Evidence Scope</span>
                <strong>70m–100m screening grid + regional unit-cost anchors</strong>
              </div>
              <div className="suite-tool-kv-row">
                <span>Required Local Review</span>
                <strong>Municipal procurement bids + CBO co-governance sign-off</strong>
              </div>
            </div>
            <p className="spectral-panel-note">
              This draft summarizes live platform calculations without inventing unverified health-dollar multipliers; attach local engineering estimates and community walk-audit logs prior to formal submission.
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
