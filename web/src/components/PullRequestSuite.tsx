import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { getCityReadiness, getCityTrustAudit } from "../lib/api";
import "./lab-enhancements.css";

interface PRItem {
  id: string;
  title: string;
  branch: string;
  filesChanged: number;
  category: string;
  description: string;
  codeSnippet: string;
}

const PR_LIST: PRItem[] = [
  {
    id: "pr-1",
    title: "feat(spectral): Live Jacobi eigensolver for Cheeger conductance & Fiedler sweeps",
    branch: "feat/cheeger-spectral-workbench",
    filesChanged: 4,
    category: "Spectral Graph Geometry",
    description:
      "Computes exact symmetric normalized Laplacian eigenvectors, swept Cheeger cuts, and redundant cooling bridge deltas interactively.",
    codeSnippet: `export function solveNormalizedLaplacian(nodes, edges, bridgeMultiplier) {
  // Computes L_sym = I - D^{-1/2} A D^{-1/2} and returns exact Fiedler embedding v_2
  const { values, vectors } = jacobiSymmetricEigen(L_sym);
  const sweep = findOptimalCheegerCut(vectors[1], adjMatrix, degrees);
  return { lambda2: values[1], cheegerPhi: sweep.phi, cutSet: sweep.partition };
}`,
  },
  {
    id: "pr-2",
    title: "feat(validation): Ordinary least-squares regression & residual test bench",
    branch: "feat/ground-truth-ols-validation",
    filesChanged: 3,
    category: "Empirical Validation",
    description:
      "Evaluates Pearson r, R², Student t-statistics, and per-station OLS residuals against citizen/NOAA/EPA field transects.",
    codeSnippet: `export function computeOlsValidation(stations) {
  const slope = sxy / sxx;
  const pearsonR = sxy / Math.sqrt(sxx * syy);
  const rSquared = pearsonR * pearsonR;
  const tStat = Math.abs(pearsonR) * Math.sqrt((n - 2) / Math.max(1e-9, 1 - rSquared));
  return { slope, pearsonR, rSquared, tStat };
}`,
  },
  {
    id: "pr-3",
    title: "fix(spectral): Block-normalized Laplacian regularization for coastal & island networks",
    branch: "fix/island-coastal-laplacian-filter",
    filesChanged: 2,
    category: "Coastal Topology Stability",
    description:
      "Prevents sparse harbor ferry edges from collapsing global λ₂ and mislabeling islands as trivial thermal cuts.",
    codeSnippet: `def compute_component_aware_laplacian(G, island_damping=0.25):
    components = list(nx.connected_components(G))
    blocks = [normalized_laplacian(G.subgraph(c)) for c in components]
    return block_diag(blocks) + island_damping * coupling_terms`,
  },
];

export default function PullRequestSuite() {
  const [selectedPr, setSelectedPr] = useState<PRItem>(PR_LIST[0]);
  const [copied, setCopied] = useState(false);

  const trustQuery = useQuery({
    queryKey: ["suite-boston-trust-audit"],
    queryFn: () => getCityTrustAudit("boston"),
    staleTime: 5 * 60 * 1000,
  });

  const readinessQuery = useQuery({
    queryKey: ["suite-boston-readiness"],
    queryFn: () => getCityReadiness("boston"),
    staleTime: 5 * 60 * 1000,
  });

  const copyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted frames.
    }
  };

  const manifest = trustQuery.data?.reproducibilityManifest ?? [];
  const verifiedFiles = manifest.filter((entry) => entry.exists && entry.sha256).length;

  return (
    <section id="pull-request-suite" className="suite-tool-card" aria-label="Reproducibility audit and contribution blueprint">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 07 · Reproducibility, SHA-256 Audit &amp; Contribution Bench</span>
          <h3>Cryptographic Provenance Manifest &amp; Method Blueprints</h3>
          <p className="suite-tool-subtitle">
            Inspect live SHA-256 artifact checksums and Boston planning readiness gates directly from the backend alongside reproducible patch blueprints.
          </p>
        </div>
        <span className="suite-status-tag tabular-nums">
          {manifest.length ? `${verifiedFiles} / ${manifest.length} artifacts SHA-256 verified` : "Checking manifest…"}
        </span>
      </div>

      {trustQuery.data ? (
        <div className="suite-tool-surface">
          <div className="spectral-panel-head">
            <div>
              <span className="eyebrow">Live Reproducibility Manifest · {trustQuery.data.cityName}</span>
              <h4 style={{ margin: "4px 0 0" }}>{readinessQuery.data?.readinessLabel ?? "Verification checks"}</h4>
            </div>
            <span className="suite-tool-option-meta tabular-nums">
              {trustQuery.data.provenanceAudit.filter((p) => p.status === "ready").length} / {trustQuery.data.provenanceAudit.length} gates ready
            </span>
          </div>
          <div className="suite-tool-table-wrap">
            <table className="suite-tool-table tabular-nums">
              <thead>
                <tr>
                  <th>Artifact</th>
                  <th>Repo Path</th>
                  <th>Size</th>
                  <th>SHA-256 Digest</th>
                </tr>
              </thead>
              <tbody>
                {manifest.map((entry) => (
                  <tr key={entry.path}>
                    <td><strong>{entry.label}</strong></td>
                    <td><code>{entry.path}</code></td>
                    <td>{entry.sizeBytes != null ? `${(entry.sizeBytes / 1024).toFixed(1)} KiB` : "Missing"}</td>
                    <td><code>{entry.sha256 ? `${entry.sha256.slice(0, 16)}…` : "unavailable"}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="suite-tool-picker" role="group" aria-label="Candidate engineering blueprints">
        {PR_LIST.map((pr) => {
          const active = selectedPr.id === pr.id;
          return (
            <button
              key={pr.id}
              type="button"
              onClick={() => setSelectedPr(pr)}
              aria-pressed={active}
              className={`suite-tool-option ${active ? "is-active" : ""}`}
            >
              <span className="suite-tool-option-meta">{pr.category}</span>
              <span className="suite-tool-option-title">{pr.title}</span>
              <span className="suite-tool-option-meta">{pr.branch} · {pr.filesChanged} files</span>
            </button>
          );
        })}
      </div>

      <div className="suite-tool-codepanel">
        <div className="suite-tool-codehead">
          <span>Branch: {selectedPr.branch}</span>
          <button type="button" onClick={() => void copyCode(selectedPr.codeSnippet)} className="suite-tool-ghostbtn">
            {copied ? "Copied Code" : "Copy Code"}
          </button>
        </div>
        <p style={{ margin: 0, fontSize: 13, color: "#cbd5e1" }}>{selectedPr.description}</p>
        <pre className="suite-tool-codepre">{selectedPr.codeSnippet}</pre>
        <div className="suite-tool-codefoot">
          <span>git checkout -b {selectedPr.branch}</span>
          <span>npm --prefix web test · tsc --noEmit</span>
        </div>
      </div>
    </section>
  );
}
