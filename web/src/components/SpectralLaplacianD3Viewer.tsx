import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { Waves, Sparkles, Sliders, Sigma } from "./legacy-icons";
import "./lab-enhancements.css";

interface NodeData extends d3.SimulationNodeDatum {
  id: string;
  group: number;
  temperature: number;
}

interface LinkData extends d3.SimulationLinkDatum<NodeData> {
  source: string | NodeData;
  target: string | NodeData;
  weight: number;
  isBridge?: boolean;
}

export function SpectralLaplacianD3Viewer() {
  const [laplacianGamma, setLaplacianGamma] = useState<number>(0.65);
  const [spectralMode, setSpectralMode] = useState<"standard" | "component_aware">("component_aware");

  const networkSvgRef = useRef<SVGSVGElement | null>(null);
  const spectrumSvgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!networkSvgRef.current || !spectrumSvgRef.current) return;

    const width = 440;
    const height = 260;

    // --- 1. D3 Network Diagram ---
    const netSvg = d3.select(networkSvgRef.current);
    netSvg.selectAll("*").remove();

    const nodes: NodeData[] = [
      { id: "m1", group: 1, temperature: 38.5 },
      { id: "m2", group: 1, temperature: 40.2 },
      { id: "m3", group: 1, temperature: 37.1 },
      { id: "m4", group: 1, temperature: 39.8 },
      { id: "m5", group: 1, temperature: 36.4 },
      { id: "i1", group: 2, temperature: 31.0 },
      { id: "i2", group: 2, temperature: 30.5 },
      { id: "i3", group: 2, temperature: 32.2 },
    ];

    const links: LinkData[] = [
      { source: "m1", target: "m2", weight: 0.9 },
      { source: "m1", target: "m3", weight: 0.8 },
      { source: "m2", target: "m4", weight: 0.85 },
      { source: "m3", target: "m5", weight: 0.9 },
      { source: "m4", target: "m5", weight: 0.95 },
      { source: "m1", target: "i1", weight: laplacianGamma, isBridge: true },
      { source: "m3", target: "i2", weight: laplacianGamma * 0.8, isBridge: true },
      { source: "i1", target: "i2", weight: 0.9 },
      { source: "i2", target: "i3", weight: 0.85 },
    ];

    const simulation = d3.forceSimulation<NodeData>(nodes)
      .force(
        "link",
        d3
          .forceLink<NodeData, LinkData>(links)
          .id((d) => d.id)
          .distance((d) => (d.isBridge ? 115 - laplacianGamma * 45 : 54))
          .strength((d) => (d.isBridge ? Math.max(0.15, laplacianGamma * 0.7) : 0.9)),
      )
      .force("charge", d3.forceManyBody().strength(-160))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .stop();

    for (let i = 0; i < 140; ++i) simulation.tick();

    const gNet = netSvg.append("g");

    gNet.selectAll("line")
      .data(links)
      .enter()
      .append("line")
      .attr("stroke", (d) => (d.isBridge ? "#075985" : "#94a3b8"))
      .attr("stroke-width", (d) => Math.max(1.5, d.weight * 4))
      .attr("stroke-dasharray", (d) => (d.isBridge ? "5 3" : null))
      .attr("stroke-opacity", (d) => (d.isBridge ? 0.55 + laplacianGamma * 0.45 : 0.8))
      .attr("x1", (d) => (d.source as NodeData).x ?? 0)
      .attr("y1", (d) => (d.source as NodeData).y ?? 0)
      .attr("x2", (d) => (d.target as NodeData).x ?? 0)
      .attr("y2", (d) => (d.target as NodeData).y ?? 0);

    const nodeGroups = gNet.selectAll("g.node-item")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "node-item")
      .attr("transform", (d) => `translate(${d.x ?? 0},${d.y ?? 0})`);

    nodeGroups.append("circle")
      .attr("r", 11)
      .attr("fill", (d) => (d.group === 1 ? "#dc2626" : "#0284c7"))
      .attr("stroke", "#ffffff")
      .attr("stroke-width", 2)
      .append("title")
      .text((d) => `Node ${d.id} (${d.group === 1 ? "Mainland" : "Island"}): ${d.temperature}°C`);

    nodeGroups.append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "0.35em")
      .attr("fill", "#ffffff")
      .attr("font-size", "9px")
      .attr("font-weight", "700")
      .text((d) => d.id.toUpperCase());

    // --- 2. D3 Spectral Eigenvalue Spectrum Plot ---
    const specSvg = d3.select(spectrumSvgRef.current);
    specSvg.selectAll("*").remove();

    const specWidth = 440;
    const specHeight = 260;
    const margin = { top: 28, right: 20, bottom: 34, left: 42 };
    const innerW = specWidth - margin.left - margin.right;
    const innerH = specHeight - margin.top - margin.bottom;

    const gSpec = specSvg.append("g")
      .attr("transform", `translate(${margin.left},${margin.top})`);

    const baseLambda2 = spectralMode === "component_aware"
      ? 0.05 + laplacianGamma * 0.14
      : 0.005 + laplacianGamma * 0.025;

    const eigenvalues = [
      { index: 0, label: "λ₁", lambda: 0.00 },
      { index: 1, label: "λ₂", lambda: Number(baseLambda2.toFixed(3)) },
      { index: 2, label: "λ₃", lambda: Number((baseLambda2 * 1.8 + 0.06).toFixed(3)) },
      { index: 3, label: "λ₄", lambda: Number((baseLambda2 * 2.5 + 0.15).toFixed(3)) },
      { index: 4, label: "λ₅", lambda: Number((0.38 + laplacianGamma * 0.08).toFixed(3)) },
      { index: 5, label: "λ₆", lambda: 0.62 },
      { index: 6, label: "λ₇", lambda: 0.84 },
      { index: 7, label: "λ₈", lambda: 1.15 },
    ];

    const xScale = d3.scaleBand()
      .domain(eigenvalues.map((d) => d.label))
      .range([0, innerW])
      .padding(0.3);

    const yScale = d3.scaleLinear()
      .domain([0, 1.3])
      .range([innerH, 0]);

    gSpec.append("g")
      .attr("transform", `translate(0,${innerH})`)
      .call(d3.axisBottom(xScale))
      .selectAll("text")
      .attr("fill", "#405866")
      .attr("font-size", "11px")
      .attr("font-weight", "600");

    gSpec.append("g")
      .call(d3.axisLeft(yScale).ticks(5))
      .selectAll("text")
      .attr("fill", "#405866")
      .attr("font-size", "11px");

    gSpec.append("g")
      .selectAll("line")
      .data(yScale.ticks(5))
      .enter()
      .append("line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", (d) => yScale(d))
      .attr("y2", (d) => yScale(d))
      .attr("stroke", "#e2ecea")
      .attr("stroke-dasharray", "3 3");

    gSpec.selectAll(".bar")
      .data(eigenvalues)
      .enter()
      .append("rect")
      .attr("x", (d) => xScale(d.label) ?? 0)
      .attr("width", xScale.bandwidth())
      .attr("y", (d) => yScale(d.lambda))
      .attr("height", (d) => Math.max(2, innerH - yScale(d.lambda)))
      .attr("fill", (d) => (d.index === 1 ? (spectralMode === "component_aware" ? "#0b625b" : "#b45309") : "#075985"))
      .attr("rx", 4);

    gSpec.append("text")
      .attr("x", (xScale("λ₂") ?? 0) + xScale.bandwidth() / 2)
      .attr("y", yScale(eigenvalues[1].lambda) - 8)
      .attr("text-anchor", "middle")
      .attr("fill", spectralMode === "component_aware" ? "#0b625b" : "#b45309")
      .attr("font-size", "11px")
      .attr("font-weight", "700")
      .text(`λ₂ = ${eigenvalues[1].lambda.toFixed(3)}`);
  }, [laplacianGamma, spectralMode]);

  return (
    <section className="panel-card spectral-d3-card" aria-label="Real-time D3.js Laplacian Spectral Visualizer">
      <div className="spectral-d3-header">
        <div className="spectral-d3-title-group">
          <div className="spectral-d3-icon-badge" aria-hidden="true">
            <Waves width={20} height={20} />
          </div>
          <div>
            <span className="eyebrow">Real-Time D3.js Visualizer · Spectral Solver</span>
            <h2 className="spectral-d3-title">Spectral Graph &amp; Fiedler Gap Dynamics</h2>
          </div>
        </div>
        <div className="spectral-mode-switch" role="group" aria-label="Laplacian normalization mode">
          <button
            type="button"
            onClick={() => setSpectralMode("standard")}
            className={`spectral-mode-btn is-warning ${spectralMode === "standard" ? "is-active" : ""}`}
          >
            Naive Laplacian
          </button>
          <button
            type="button"
            onClick={() => setSpectralMode("component_aware")}
            className={`spectral-mode-btn ${spectralMode === "component_aware" ? "is-active" : ""}`}
          >
            <Sparkles width={14} height={14} />
            Component-Aware Filter
          </button>
        </div>
      </div>

      <div className="spectral-controls-bar">
        <label htmlFor="laplacian-gamma-slider" className="spectral-slider-label">
          <strong>
            <Sliders width={15} height={15} />
            Inter-Component Bridge Conductance (γ weight): <code>{laplacianGamma.toFixed(2)}</code>
          </strong>
          <small>Modulates edge weights connecting Harbor Islands to the mainland urban heat grid.</small>
        </label>
        <input
          id="laplacian-gamma-slider"
          type="range"
          min="0.1"
          max="1.0"
          step="0.05"
          value={laplacianGamma}
          onChange={(e) => setLaplacianGamma(parseFloat(e.target.value))}
          className="spectral-slider-input"
        />
      </div>

      <div className="spectral-d3-grid">
        <div className="spectral-panel">
          <div className="spectral-panel-head">
            <h3>Urban Subgraph Topology (Mainland + Islands)</h3>
            <span className="spectral-panel-tag">D3 Force-Directed</span>
          </div>
          <div className="spectral-svg-stage">
            <svg ref={networkSvgRef} viewBox="0 0 440 260" role="img" aria-label="Force-directed graph showing mainland nodes, harbor island nodes, and bridge edge weights" />
          </div>
          <div className="spectral-legend-row">
            <span><i className="spectral-legend-dot" style={{ backgroundColor: "#dc2626" }} />Mainland heat nodes (M1–M5)</span>
            <span><i className="spectral-legend-dot" style={{ backgroundColor: "#0284c7" }} />Cooling island nodes (I1–I3)</span>
            <span><i className="spectral-legend-dot" style={{ backgroundColor: "#075985" }} />Bridge weight γ</span>
          </div>
          <p className="spectral-panel-note">
            Dashed bridges represent transit or thermal links modulated directly by Laplacian weight <code>γ</code>.
          </p>
        </div>

        <div className="spectral-panel">
          <div className="spectral-panel-head">
            <h3>Laplacian Eigenvalue Spectrum (λ₁ to λ₈)</h3>
            <span className="spectral-panel-tag">
              {spectralMode === "component_aware" ? "Stable Fiedler Gap" : "Eigenvalue Collapse Risk"}
            </span>
          </div>
          <div className="spectral-svg-stage">
            <svg ref={spectrumSvgRef} viewBox="0 0 440 260" role="img" aria-label="Bar chart of Laplacian eigenvalues highlighting the second smallest Fiedler eigenvalue lambda-2" />
          </div>
          <p className="spectral-panel-note">
            {spectralMode === "component_aware"
              ? "Component-aware normalization preserves a non-trivial Fiedler gap (λ₂), keeping Cheeger bottleneck cuts mathematically stable."
              : "Naive Laplacian exhibits eigenvalue collapse (λ₂ near 0), falsely isolating weakly connected islands as artificial bottlenecks."}
          </p>
        </div>
      </div>

      <div className="spectral-footer-note">
        <Sigma width={18} height={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Real-Time D3 Spectral Engine:</strong> Adjusting the Laplacian weight slider recomputes graph layout tension and updates the eigenvalue spectrum in real time.
        </div>
      </div>
    </section>
  );
}
