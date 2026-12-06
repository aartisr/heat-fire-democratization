import { useMemo, useState } from "react";
import * as d3 from "d3";

import {
  buildDualComponentSpectralExportPayload,
  computeDualComponentSpectrum,
} from "../lib/solution-suite-engine";
import "./lab-enhancements.css";

function fiedlerFill(val: number): string {
  const clamped = Math.max(-0.5, Math.min(0.5, val));
  return d3.interpolateRdYlBu(0.5 - clamped);
}

export default function SpectralGraphFilter() {
  const [filterMode, setFilterMode] = useState<"standard" | "component_aware">("component_aware");
  const [islandDamping, setIslandDamping] = useState<number>(0.25);

  const spectrum = useMemo(() => computeDualComponentSpectrum(islandDamping), [islandDamping]);

  const handleExportJson = () => {
    const payload = buildDualComponentSpectralExportPayload({
      result: spectrum,
      filterMode,
    });
    const jsonText = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `coastal-spectral-analysis-${filterMode}-gamma-${islandDamping.toFixed(2)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section id="spectral-graph-filter" className="suite-tool-card" aria-label="Component-aware spectral filter">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 03 · Numerical Jacobi example for coastal topologies</span>
          <h3>Coastal &amp; Island Component-Aware Normalized Laplacian</h3>
          <p className="suite-tool-subtitle">
            Real symmetric eigendecomposition on a synthetic 12-node mainland + harbor-island network. Under the chosen assumptions, weak ferry links change λ₂ and the partition; block normalization illustrates one way to inspect component effects. This is not a city measurement or a guaranteed “true” seam.
          </p>
        </div>
        <div className="cheeger-header-actions">
          <span className="suite-status-tag tabular-nums">
            {filterMode === "standard"
              ? `Naive λ₂ = ${spectrum.naiveLambda2.toFixed(4)}`
              : `Block-Aware λ₂ = ${spectrum.awareLambda2.toFixed(4)}`}
          </span>
          <button type="button" className="button-link secondary" onClick={handleExportJson}>
            Export JSON
          </button>
        </div>
      </div>

      <div className="spectral-controls-bar">
        <div className="spectral-mode-switch" role="group" aria-label="Laplacian normalization algorithm">
          <button
            type="button"
            onClick={() => setFilterMode("standard")}
            className={`spectral-mode-btn is-warning ${filterMode === "standard" ? "is-active" : ""}`}
          >
            Naive Global Laplacian
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("component_aware")}
            className={`spectral-mode-btn ${filterMode === "component_aware" ? "is-active" : ""}`}
          >
            Component-Aware Block Laplacian
          </button>
        </div>

        <label htmlFor="island-damping-slider" className="spectral-slider-label">
          <strong>
            Harbor Ferry / Bridge Weight (γ): <code className="tabular-nums">{islandDamping.toFixed(2)}</code>
          </strong>
          <input
            id="island-damping-slider"
            type="range"
            min="0.05"
            max="1.0"
            step="0.05"
            value={islandDamping}
            onChange={(e) => setIslandDamping(parseFloat(e.target.value))}
            className="spectral-slider-input"
          />
        </label>
      </div>

      <div className="suite-tool-split">
        <div className="suite-d3-chart-box">
          <div className="suite-d3-caption">
            <span>{filterMode === "standard" ? "Naive Fiedler Partition (v₂)" : "Component-Aware Inland Cut"}</span>
            <span>Dashed red = spectral cut edges</span>
          </div>
          <svg viewBox="0 0 515 275" className="suite-d3-svg" role="img" aria-label="Interactive D3 mainland and harbor island spectral partitioning graph">
            <rect x="24" y="24" width="300" height="225" rx="14" fill="rgba(11,98,91,0.035)" stroke="rgba(11,98,91,0.16)" />
            <text x="38" y="45" className="suite-svg-label">Mainland Urban Core (G₁)</text>
            <rect x="352" y="55" width="142" height="194" rx="14" fill="rgba(7,89,133,0.04)" stroke="rgba(7,89,133,0.18)" />
            <text x="366" y="76" className="suite-svg-label">Harbor Island (G₂)</text>

            {spectrum.edges.map((edge, idx) => {
              const s = spectrum.nodes[edge.source];
              const t = spectrum.nodes[edge.target];
              if (!s || !t) return null;
              const isCut = filterMode === "standard" ? edge.isNaiveCut : edge.isAwareCut;
              return (
                <line
                  key={idx}
                  x1={s.x}
                  y1={s.y}
                  x2={t.x}
                  y2={t.y}
                  stroke={isCut ? "#dc2626" : edge.isBridge ? "#075985" : "#94a3b8"}
                  strokeWidth={isCut ? 3 : edge.isBridge ? Math.max(1.5, islandDamping * 4) : 2}
                  strokeDasharray={isCut || edge.isBridge ? "5 4" : undefined}
                />
              );
            })}

            {spectrum.nodes.map((node) => {
              const fVal = filterMode === "standard" ? node.naiveFiedler : node.componentAwareFiedler;
              return (
                <g key={node.id}>
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="15"
                    fill={fiedlerFill(fVal)}
                    stroke="#102033"
                    strokeWidth="1.5"
                  />
                  <text x={node.x} y={node.y + 3.5} textAnchor="middle" className="suite-svg-node-text">
                    {node.id}
                  </text>
                  <text x={node.x} y={node.y + 26} textAnchor="middle" className="suite-svg-label">
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="suite-tool-surface">
          <div className="spectral-panel-head">
            <h3>Eigenvalue &amp; Cut Diagnostics</h3>
            <span className="spectral-panel-tag">
              {filterMode === "standard" && spectrum.falsePositiveIslandSplit
                ? "Artifact: island trivially split"
                : "Inland seam preserved"}
            </span>
          </div>

          <div className="suite-tool-kv-list tabular-nums">
            <div className="suite-tool-kv-row">
              <span>Naive Global Spectral Gap (λ₂)</span>
              <strong>{spectrum.naiveLambda2.toFixed(4)}</strong>
            </div>
            <div className="suite-tool-kv-row">
              <span>Component-Aware Core λ₂</span>
              <strong>{spectrum.awareLambda2.toFixed(4)}</strong>
            </div>
            <div className="suite-tool-kv-row">
              <span>Bridge Link Weight (γ · 0.22)</span>
              <strong>{(islandDamping * 0.22).toFixed(3)}</strong>
            </div>
            <div className="suite-tool-kv-row">
              <span>Spectral Cut Edges Flagged</span>
              <strong>{filterMode === "standard" ? spectrum.naiveCutEdgeCount : spectrum.awareCutEdgeCount}</strong>
            </div>
          </div>

          <div className="suite-tool-kv-list tabular-nums">
            <div className="suite-tool-kv-row">
              <span>Naive Spectrum (λ₁..λ₆)</span>
              <code>[{spectrum.naiveEigenvalues.map((v) => v.toFixed(3)).join(", ")}]</code>
            </div>
            <div className="suite-tool-kv-row">
              <span>Core Spectrum (λ₁..λ₆)</span>
              <code>[{spectrum.awareEigenvalues.map((v) => v.toFixed(3)).join(", ")}]</code>
            </div>
          </div>

          <p className="spectral-panel-note">
            {filterMode === "standard"
              ? spectrum.falsePositiveIslandSplit
                ? "Because harbor connectivity is weak, the global Fiedler vector assigns uniform opposite signs to the island vs. mainland—masking the inland thermal bottleneck between Core-NE and Spine."
                : "At high ferry bridge weight (γ), global coupling begins transferring across the harbor link."
              : "Normalizing connected blocks independently isolates the real inland pedestrian heat seam (Core-NE ↔ Spine and Rail-Seam ↔ Asphalt-S) regardless of harbor topology."}
          </p>
        </div>
      </div>

      <div className="suite-tool-callout">
        <span>
          <strong>Formulation:</strong>{" "}
          <code>L_comp = ⨁_k (I_k − D_k^(−1/2) W_k D_k^(−1/2)) + γ · W_inter</code> — solved live above using symmetric Jacobi rotations.
        </span>
      </div>
    </section>
  );
}
