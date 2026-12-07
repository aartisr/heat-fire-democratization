import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import * as d3 from "d3";
import { getHeatSinkAnalysis, heatSinkAnalysisQueryKey } from "../lib/api";
import type { HeatSinkRankedZone } from "../lib/types";
import { Sigma, Waves, CheckCircle2 } from "./legacy-icons";
import "./lab-enhancements.css";

type OverlayDisplayMode = "hybrid" | "heatmap" | "seams";
type ThresholdFilter = "all" | "moderate" | "high" | "peak";

function coolingPotentialColor(score: number, alpha = 1): string {
  const t = Math.max(0, Math.min(1, (score - 15) / 85));
  const stops: Array<[number, [number, number, number]]> = [
    [0.0, [203, 213, 225]],
    [0.35, [56, 189, 248]],
    [0.62, [13, 148, 136]],
    [0.82, [5, 150, 105]],
    [1.0, [245, 158, 11]],
  ];
  for (let i = 1; i < stops.length; i += 1) {
    const [t1, c1] = stops[i];
    const [t0, c0] = stops[i - 1];
    if (t <= t1) {
      const u = (t - t0) / Math.max(1e-6, t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * u);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * u);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * u);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(245, 158, 11, ${alpha})`;
}

function passesThreshold(score: number, filter: ThresholdFilter): boolean {
  if (filter === "peak") return score >= 75;
  if (filter === "high") return score >= 60;
  if (filter === "moderate") return score >= 45;
  return true;
}

function geometryCentroid(geometry: unknown): [number, number] | null {
  const points: Array<[number, number]> = [];
  const walk = (node: unknown) => {
    if (!Array.isArray(node)) return;
    if (node.length >= 2 && typeof node[0] === "number" && typeof node[1] === "number") {
      points.push([node[0], node[1]]);
      return;
    }
    node.forEach(walk);
  };
  if (geometry && typeof geometry === "object" && "coordinates" in geometry) {
    walk((geometry as { coordinates?: unknown }).coordinates);
  }
  if (!points.length) return null;
  return [
    points.reduce((sum, point) => sum + point[0], 0) / points.length,
    points.reduce((sum, point) => sum + point[1], 0) / points.length,
  ];
}

interface HeatSinkAnalysisProps {
  cityId?: string;
}

export default function HeatSinkAnalysis({ cityId = "boston" }: HeatSinkAnalysisProps) {
  const [tau, setTau] = useState(1.2);
  const [fiedlerWeight, setFiedlerWeight] = useState(0.55);
  const [seamPermeability, setSeamPermeability] = useState(0.65);
  const [requestedParameters, setRequestedParameters] = useState({
    tau: 1.2,
    fiedlerWeight: 0.55,
    seamPermeability: 0.65,
  });
  const [displayMode, setDisplayMode] = useState<OverlayDisplayMode>("hybrid");
  const [thresholdFilter, setThresholdFilter] = useState<ThresholdFilter>("all");
  const [zoom, setZoom] = useState(1);
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);
  const [hoveredCell, setHoveredCell] = useState<{
    cellId: string;
    score: number;
    reach: number;
    fiedler: number;
    lng: number;
    lat: number;
    classification: string;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setRequestedParameters({ tau, fiedlerWeight, seamPermeability });
    }, 300);
    return () => window.clearTimeout(timeout);
  }, [tau, fiedlerWeight, seamPermeability]);

  const query = useQuery({
    queryKey: heatSinkAnalysisQueryKey({ cityId, ...requestedParameters }),
    queryFn: ({ signal }) => getHeatSinkAnalysis({ cityId, ...requestedParameters }, signal),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60 * 1000,
  });

  const data = query.data;

  const activeZone = useMemo<HeatSinkRankedZone | null>(() => {
    if (!data?.rankedZones.length) return null;
    if (selectedCellId) {
      const match = data.rankedZones.find((z) => z.cellId === selectedCellId);
      if (match) return match;
      const feat = data.cellsGeojson.features.find((f) => String(f.properties?.cell_id) === selectedCellId);
      if (feat) {
        const p = feat.properties ?? {};
        return {
          rank: 0,
          cellId: String(p.cell_id ?? selectedCellId),
          centroid: [Number(p.centroid_lng ?? 0), Number(p.centroid_lat ?? 0)],
          potentialScore: Number(p.passive_cooling_potential ?? 0),
          tier: (p.potential_class as HeatSinkRankedZone["tier"]) ?? "Moderate",
          classification: String(p.classification ?? "Neighborhood Pocket"),
          fiedlerEntry: Number(p.fiedler_entry ?? 0),
          fiedlerLeverage: Number(p.fiedler_leverage ?? 0),
          heatKernelReachPct: Number(p.heat_kernel_reach_pct ?? 0),
          conductance: Number(p.conductance ?? 0),
          resistanceProxy: Number(p.cooling_sink_resistance_proxy ?? 0),
          cheegerBoundary: Boolean(p.cheeger_boundary),
          coolingSink: Boolean(p.cooling_sink),
          estimatedReliefC: Number(p.estimated_relief_c ?? 0.5),
          rationale: "Selected study cell inspected from the spectral heatmap overlay.",
        };
      }
    }
    return data.rankedZones[0];
  }, [data, selectedCellId]);

  const projectedData = useMemo(() => {
    if (!data?.cellsGeojson.features.length) return null;
    const width = 760;
    const height = 520;
    // Some exported polygon rings are intentionally not suitable for
    // d3.geoBounds (they can make the bounds appear to span the whole world).
    // Fit the viewport to the verified cell centroids instead, then draw the
    // polygon paths in that stable projection.
    const framingPoints = data.cellsGeojson.features.flatMap((feature) => {
      const centroid = geometryCentroid(feature.geometry);
      if (!centroid) return [];
      return [{
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: centroid },
        properties: {},
      }];
    });
    const framingCollection = {
      type: "FeatureCollection" as const,
      features: framingPoints,
    } as d3.GeoPermissibleObjects;
    const projection = d3.geoMercator().fitExtent(
      [
        [28, 22],
        [width - 28, height - 22],
      ],
      framingCollection,
    );
    const pathGenerator = d3.geoPath(projection);
    const cells = data.cellsGeojson.features.map((feature) => {
      const p = feature.properties ?? {};
      const centroid = geometryCentroid(feature.geometry);
      const lng = centroid?.[0] ?? Number(p.centroid_lng ?? -71.08);
      const lat = centroid?.[1] ?? Number(p.centroid_lat ?? 42.32);
      const xy = projection([lng, lat]) ?? [width / 2, height / 2];
      return {
        feature,
        cellId: String(p.cell_id ?? ""),
        score: Number(p.passive_cooling_potential ?? 0),
        reach: Number(p.heat_kernel_reach_pct ?? 0),
        fiedler: Number(p.fiedler_entry ?? 0),
        classification: String(p.classification ?? ""),
        cheegerBoundary: Boolean(p.cheeger_boundary),
        coolingSink: Boolean(p.cooling_sink),
        lng,
        lat,
        cx: xy[0],
        cy: xy[1],
        pathD: pathGenerator(feature as d3.GeoPermissibleObjects) ?? "",
      };
    });

    return {
      width,
      height,
      boundaryFeatures: data.boundaryGeojson?.features ?? [],
      cells,
      projection,
    };
  }, [data]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !projectedData) return;

    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    const { width, height, cells, boundaryFeatures, projection } = projectedData;
    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle light lab backdrop
    ctx.fillStyle = "#f4f8fa";
    ctx.fillRect(0, 0, width, height);

    // Subtle coordinate grid
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1;
    for (let x = 60; x < width; x += 80) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 50; y < height; y += 80) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Keep the lab grid fixed while zooming the geographic layer around the
    // center of the viewport.
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-width / 2, -height / 2);

    // Draw all geographic paths through the active D3 canvas context. This
    // avoids browser differences in Canvas Path2D SVG-string parsing.
    const drawPath = d3.geoPath(projection).context(ctx);

    // Smooth Gaussian thermal-cooling heatmap overlay
    const filteredCells = cells.filter((c) => passesThreshold(c.score, thresholdFilter));
    ctx.save();
    for (const cell of filteredCells) {
      const norm = Math.max(0.15, Math.min(1, (cell.score - 15) / 85));
      const radius = 26 + norm * 28;
      const grad = ctx.createRadialGradient(cell.cx, cell.cy, 2, cell.cx, cell.cy, radius);
      grad.addColorStop(0, coolingPotentialColor(cell.score, 0.08));
      grad.addColorStop(0.52, coolingPotentialColor(cell.score, 0.03));
      grad.addColorStop(1, coolingPotentialColor(cell.score, 0));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cell.cx, cell.cy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // The reliable square-cell layer below is the source of truth for the
    // visual grid. Do not fill exported polygon rings here: malformed rings
    // can create a false city-wide fill in Canvas.
    if (displayMode !== "heatmap") {
      for (const cell of filteredCells) {
        const markerSize = 9;
        ctx.fillStyle = coolingPotentialColor(cell.score, 0.94);
        ctx.fillRect(cell.cx - markerSize / 2, cell.cy - markerSize / 2, markerSize, markerSize);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
        ctx.lineWidth = 1.25;
        ctx.strokeRect(cell.cx - markerSize / 2, cell.cy - markerSize / 2, markerSize, markerSize);
      }
    }

    // Draw the actual municipal boundary last so it remains visible above the
    // cells without filling over or obscuring the heatmap.
    ctx.save();
    ctx.beginPath();
    for (const feature of boundaryFeatures) {
      drawPath(feature as d3.GeoPermissibleObjects);
    }
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.restore();

    // Highlight active/selected cell
    const focusId = hoveredCell?.cellId ?? activeZone?.cellId;
    if (focusId) {
      const target = cells.find((c) => c.cellId === focusId);
      if (target?.pathD) {
        ctx.beginPath();
        drawPath(target.feature as d3.GeoPermissibleObjects);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
      if (target) {
        ctx.beginPath();
        ctx.arc(target.cx, target.cy, 6, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.strokeStyle = "#0b625b";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }, [activeZone?.cellId, displayMode, hoveredCell?.cellId, projectedData, thresholdFilter, zoom]);

  const handleReset = () => {
    setTau(1.2);
    setFiedlerWeight(0.55);
    setSeamPermeability(0.65);
    setDisplayMode("hybrid");
    setThresholdFilter("all");
    setZoom(1);
    setSelectedCellId(null);
  };

  const modeDescription = displayMode === "hybrid"
    ? "Colored cells show modeled passive-cooling potential; the dashed outline shows the city boundary."
    : displayMode === "heatmap"
    ? "Soft colored circles show only the modeled passive-cooling potential; no cell grid or seam outlines are shown."
    : "Cheeger Seams emphasizes cells identified as low-conductance transition areas with a dark outline; it does not fill the city."

  const handleExportGeoJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data.cellsGeojson, null, 2)], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${cityId}-heat-sink-potential-tau-${tau.toFixed(1)}.geojson`;
    link.click();
    URL.revokeObjectURL(url);
    setExportNotice("Exported GeoJSON overlay with spectral potential metrics.");
    window.setTimeout(() => setExportNotice(null), 2600);
  };

  const findNearestCell = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !projectedData) return null;
    const rect = canvas.getBoundingClientRect();
    const rawPx = ((clientX - rect.left) / Math.max(1, rect.width)) * projectedData.width;
    const rawPy = ((clientY - rect.top) / Math.max(1, rect.height)) * projectedData.height;
    const px = (rawPx - projectedData.width / 2) / zoom + projectedData.width / 2;
    const py = (rawPy - projectedData.height / 2) / zoom + projectedData.height / 2;

    let closest: (typeof projectedData.cells)[number] | null = null;
    let minDist = 28;
    for (const cell of projectedData.cells) {
      if (!passesThreshold(cell.score, thresholdFilter)) continue;
      const dist = Math.hypot(cell.cx - px, cell.cy - py);
      if (dist < minDist) {
        minDist = dist;
        closest = cell;
      }
    }
    return closest;
  };

  const inspectCell = (
    cell: NonNullable<typeof projectedData>["cells"][number],
    clientX: number,
    clientY: number,
  ) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    setHoveredCell({
      cellId: cell.cellId,
      score: cell.score,
      reach: cell.reach,
      fiedler: cell.fiedler,
      lng: cell.lng,
      lat: cell.lat,
      classification: cell.classification,
      clientX: rect ? clientX - rect.left : 0,
      clientY: rect ? clientY - rect.top : 0,
    });
  };

  return (
    <section id="heat-sink-analysis" className="suite-tool-card" aria-label="Heat-Sink Analysis Workbench">
      <div className="suite-tool-head">
        <div className="suite-tool-title-wrap">
          <div className="spectral-d3-icon-badge" aria-hidden="true">
            <Waves width={20} height={20} />
          </div>
          <div>
            <span className="eyebrow">Step 09 · Laplacian Heat-Kernel Diffusion</span>
            <h3>Spectral Heat-Sink Potential &amp; Passive Cooling Heatmap</h3>
            <p className="suite-tool-subtitle">
              Identifies where passive cooling interventions diffuse farthest across the selected city&apos;s spatial graph using Fiedler eigenvector centrality, Cheeger cut seams, and heat-kernel propagation.
            </p>
          </div>
        </div>
        <div className="suite-tool-actions">
          <button type="button" className="button-link secondary" onClick={handleReset}>
            Reset parameters
          </button>
          <button type="button" className="button-link" onClick={handleExportGeoJson} disabled={!data}>
            Export GeoJSON
          </button>
        </div>
      </div>

      {exportNotice ? (
        <div className="suite-tool-callout" role="status">
          <CheckCircle2 width={16} height={16} />
          <span>{exportNotice}</span>
        </div>
      ) : null}

      <div className="suite-tool-stats heatsink-kpi-strip" aria-label="Spectral graph summary">
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Peak Potential</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {data ? `${data.summary.peakPotentialScore.toFixed(1)} / 100` : "—"}
          </strong>
          <span className="suite-tool-stat-note">
            {data ? `${data.summary.peakPotentialCells} peak zones (≥ 75)` : "Loading graph"}
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Effective Spectral Gap (λ₂)</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {data ? data.summary.effectiveLambda2.toFixed(4) : "—"}
          </strong>
          <span className="suite-tool-stat-note">
            {data ? `Baseline ${data.summary.baselineLambda2.toFixed(4)}` : "Computing Rayleigh"}
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Corridor Reach Share</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {data ? `${data.summary.reachableSharePct.toFixed(1)}%` : "—"}
          </strong>
          <span className="suite-tool-stat-note">
            {data ? `${data.summary.totalCells} study cells modeled` : "Selected-city spatial graph"}
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">High-Leverage Zones</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {data ? `${data.summary.highPotentialCells}` : "—"}
          </strong>
          <span className="suite-tool-stat-note">
            {data ? `${data.summary.bridgeableCells} Cheeger seam bridges` : "Conductance weighted"}
          </span>
        </div>
      </div>

      <div className="heatsink-console">
        <aside className="heatsink-controls" aria-label="Spectral diffusion controls">
          <div className="heatsink-control-group">
            <label className="heatsink-slider-label" htmlFor="heatsink-tau">
              <span>Diffusion Horizon (τ)</span>
              <code className="tabular-nums">{tau.toFixed(2)}</code>
            </label>
            <input
              id="heatsink-tau"
              type="range"
              min="0.2"
              max="3.0"
              step="0.1"
              value={tau}
              onChange={(e) => setTau(parseFloat(e.target.value))}
              className="spectral-slider-input"
            />
            <small>Controls heat-kernel reach across street corridors via exp(−τ·L_sym).</small>
          </div>

          <div className="heatsink-control-group">
            <label className="heatsink-slider-label" htmlFor="heatsink-fiedler">
              <span>Cheeger Seam Weight (ω_F)</span>
              <code className="tabular-nums">{fiedlerWeight.toFixed(2)}</code>
            </label>
            <input
              id="heatsink-fiedler"
              type="range"
              min="0.0"
              max="1.0"
              step="0.05"
              value={fiedlerWeight}
              onChange={(e) => setFiedlerWeight(parseFloat(e.target.value))}
              className="spectral-slider-input"
            />
            <small>Prioritizes transition cells along Fiedler eigenvector bottlenecks.</small>
          </div>

          <div className="heatsink-control-group">
            <label className="heatsink-slider-label" htmlFor="heatsink-perm">
              <span>Corridor Permeability (γ)</span>
              <code className="tabular-nums">{seamPermeability.toFixed(2)}</code>
            </label>
            <input
              id="heatsink-perm"
              type="range"
              min="0.1"
              max="1.0"
              step="0.05"
              value={seamPermeability}
              onChange={(e) => setSeamPermeability(parseFloat(e.target.value))}
              className="spectral-slider-input"
            />
            <small>Scales cross-cut coupling weight across separated thermal clusters.</small>
          </div>

          <div className="heatsink-control-group">
            <span className="heatsink-group-label">Overlay mode</span>
            <div className="map-segmented-control" role="group" aria-label="Heatmap overlay mode">
              {([
                { id: "hybrid", label: "Heatmap + Grid" },
                { id: "heatmap", label: "Heatmap Only" },
                { id: "seams", label: "Cheeger Seams" },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={displayMode === item.id ? "active" : ""}
                  onClick={() => setDisplayMode(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <p className="heatsink-mode-description">{modeDescription}</p>
          </div>

          <div className="heatsink-control-group">
            <span className="heatsink-group-label">Potential threshold</span>
            <div className="map-segmented-control" role="group" aria-label="Cooling potential threshold">
              {([
                { id: "all", label: "All cells" },
                { id: "moderate", label: "≥ 45 Moderate" },
                { id: "high", label: "≥ 60 High" },
                { id: "peak", label: "≥ 75 Peak" },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={thresholdFilter === item.id ? "active" : ""}
                  onClick={() => setThresholdFilter(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {activeZone ? (
            <div className="heatsink-inspector" aria-live="polite">
              <div className="heatsink-inspector-head">
                <span className="eyebrow">Inspected cell · #{activeZone.cellId}</span>
                <strong className="tabular-nums">{activeZone.potentialScore.toFixed(1)} / 100</strong>
              </div>
              <p className="heatsink-inspector-class">
                {activeZone.classification} · {activeZone.tier} potential
              </p>
              <div className="suite-tool-kv-list">
                <div className="suite-tool-kv-row">
                  <span>Fiedler vector v₂(i)</span>
                  <strong className="tabular-nums">{activeZone.fiedlerEntry.toFixed(4)}</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Heat-kernel reach</span>
                  <strong className="tabular-nums">{activeZone.heatKernelReachPct.toFixed(1)}%</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Local conductance φ</span>
                  <strong className="tabular-nums">{activeZone.conductance.toFixed(3)}</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Relative relief signal</span>
                  <strong className="tabular-nums">−{activeZone.estimatedReliefC.toFixed(2)}°C proxy</strong>
                </div>
              </div>
              <p className="spectral-panel-note">{activeZone.rationale}</p>
            </div>
          ) : null}
        </aside>

        <div className="heatsink-stage-wrap">
          <div className="heatsink-stage-head">
            <div>
              <strong>{data?.cityName ?? "Selected City"} Passive Cooling Heatmap Overlay</strong>
              <span className="heatsink-stage-meta">
                {data?.cityName ?? "Selected city"} · {data?.summary.totalCells ?? 0} spectral cells · Click any cell to inspect
                {query.isFetching && data ? " · Updating parameters…" : ""}
              </span>
            </div>
            <Link
              to="/cities/$cityId"
              params={{ cityId }}
              search={{ view: "explore" }}
              className="button-link secondary"
            >
              Open full street map →
            </Link>
            <div className="heatsink-zoom-controls" aria-label="Heatmap zoom controls">
              <button type="button" onClick={() => setZoom((value) => Math.max(1, Number((value - 0.25).toFixed(2))))} aria-label="Zoom out">−</button>
              <span>{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((value) => Math.min(4, Number((value + 0.25).toFixed(2))))} aria-label="Zoom in">+</button>
              <button type="button" onClick={() => setZoom(1)}>Reset</button>
            </div>
          </div>

          <div className="heatsink-canvas-frame">
            {query.isLoading && !data ? (
              <div className="heatsink-loading">Computing Laplacian diffusion heatmap…</div>
            ) : query.isError && !data ? (
              <div className="heatsink-loading">
                Could not load the spectral graph data.
                <small>
                  {query.error instanceof Error ? ` ${query.error.message}` : " Check that the analysis API is running."}
                </small>
                <button type="button" className="button-link" onClick={() => void query.refetch()}>Try again</button>
              </div>
            ) : (
              <>
                <canvas
                  ref={canvasRef}
                  className="heatsink-canvas"
                  aria-label={`Interactive spatial heatmap overlay of ${data?.cityName ?? "selected city"} passive cooling potential`}
                  onPointerMove={(e) => {
                    const hit = findNearestCell(e.clientX, e.clientY);
                    if (hit) inspectCell(hit, e.clientX, e.clientY);
                    else setHoveredCell(null);
                  }}
                  onPointerLeave={() => setHoveredCell(null)}
                  onClick={(e) => {
                    const hit = findNearestCell(e.clientX, e.clientY);
                    if (hit) setSelectedCellId(hit.cellId);
                  }}
                />
                <div
                  className="heatsink-cell-overlay"
                  aria-label="Modeled spectral cells"
                  style={{ transform: `scale(${zoom})` }}
                >
                  {displayMode !== "heatmap" && projectedData?.cells
                    .filter((cell) => passesThreshold(cell.score, thresholdFilter))
                    .map((cell) => (
                      <button
                        key={`cell-marker-${cell.cellId}`}
                        type="button"
                        className={`heatsink-cell-marker ${activeZone?.cellId === cell.cellId ? "is-selected" : ""} ${displayMode === "seams" && cell.cheegerBoundary ? "is-seam" : ""}`}
                        style={{
                          left: `${(cell.cx / projectedData.width) * 100}%`,
                          top: `${(cell.cy / projectedData.height) * 100}%`,
                          backgroundColor: coolingPotentialColor(cell.score, 0.96),
                        }}
                        aria-label={`Cell ${cell.cellId}, ${cell.score.toFixed(1)} out of 100 passive-cooling potential`}
                        onMouseEnter={(event) => inspectCell(cell, event.clientX, event.clientY)}
                        onFocus={(event) => {
                          const rect = event.currentTarget.getBoundingClientRect();
                          inspectCell(cell, rect.left + rect.width / 2, rect.top + rect.height / 2);
                        }}
                        onClick={() => setSelectedCellId(cell.cellId)}
                      />
                    ))}
                </div>
                <svg
                  className="heatsink-cell-svg-overlay"
                  viewBox={`0 0 ${projectedData?.width ?? 760} ${projectedData?.height ?? 520}`}
                  role="img"
                  aria-label="117 modeled spectral cells"
                  style={{ transform: `scale(${zoom})` }}
                >
                  {projectedData?.cells
                    .filter((cell) => passesThreshold(cell.score, thresholdFilter))
                    .map((cell) => displayMode === "heatmap" ? (
                      <circle
                        key={`cell-svg-${cell.cellId}`}
                        cx={cell.cx}
                        cy={cell.cy}
                        r="9"
                        fill={coolingPotentialColor(cell.score, 0.76)}
                        stroke="none"
                      />
                    ) : (
                      <rect
                        key={`cell-svg-${cell.cellId}`}
                        x={cell.cx - 6}
                        y={cell.cy - 6}
                        width="12"
                        height="12"
                        rx="2"
                        fill={coolingPotentialColor(cell.score, 0.98)}
                        stroke={activeZone?.cellId === cell.cellId ? "#0f172a" : displayMode === "seams" && cell.cheegerBoundary ? "#111827" : "#ffffff"}
                        strokeWidth={activeZone?.cellId === cell.cellId ? 2.5 : displayMode === "seams" && cell.cheegerBoundary ? 3 : 1.5}
                      />
                    ))}
                </svg>
              </>
            )}
          </div>

          <div className="heatsink-hover-readout" role="status" aria-live="polite">
            {hoveredCell ? (
              <>
                <div>
                  <span className="eyebrow">Preview · Cell #{hoveredCell.cellId}</span>
                  <strong>{hoveredCell.classification}</strong>
                </div>
                <div>
                  <span>Potential</span>
                  <strong className="tabular-nums">{hoveredCell.score.toFixed(1)} / 100</strong>
                </div>
                <div>
                  <span>Heat-kernel reach</span>
                  <strong className="tabular-nums">{hoveredCell.reach.toFixed(1)}%</strong>
                </div>
                <div>
                  <span>Location</span>
                  <strong className="tabular-nums">{hoveredCell.lat.toFixed(4)}°N, {Math.abs(hoveredCell.lng).toFixed(4)}°W</strong>
                </div>
                <small>Click the cell to pin its full explanation in the inspector.</small>
              </>
            ) : (
              <span>Hover or focus a cell for a preview; click it to pin the full details.</span>
            )}
          </div>

          <div className="heatsink-colorbar-row" aria-label="Heatmap potential color ramp and threshold filters">
            <button
              type="button"
              className={`heatsink-legend-chip ${thresholdFilter === "all" ? "is-active" : ""}`}
              onClick={() => setThresholdFilter("all")}
              title="Show all cells (15–100)"
            >
              All cells (15–100)
            </button>
            <div className="heatsink-colorbar" aria-hidden="true" />
            <button
              type="button"
              className={`heatsink-legend-chip ${thresholdFilter === "moderate" ? "is-active" : ""}`}
              onClick={() => setThresholdFilter("moderate")}
              title="Filter to moderate and above (≥ 45)"
            >
              Moderate (≥ 45)
            </button>
            <button
              type="button"
              className={`heatsink-legend-chip ${thresholdFilter === "high" ? "is-active" : ""}`}
              onClick={() => setThresholdFilter("high")}
              title="Filter to high potential (≥ 60)"
            >
              High (≥ 60)
            </button>
            <button
              type="button"
              className={`heatsink-legend-chip ${thresholdFilter === "peak" ? "is-active" : ""}`}
              onClick={() => setThresholdFilter("peak")}
              title="Filter to peak potential (≥ 75)"
            >
              Peak (≥ 75)
            </button>
          </div>
          <p className="heatsink-map-explainer">
            <strong>How to read this map:</strong> the large outline is the study boundary. Each clearly outlined colored square is one modeled spectral cell; there are {data ? data.cellsGeojson.features.filter((feature) => passesThreshold(Number(feature.properties?.passive_cooling_potential ?? 0), thresholdFilter)).length : 0} visible cells in this view. Blue indicates lower modeled potential, green higher potential, and orange peak potential. The white circle marks the selected top-ranked cell. Click any square to inspect its proxy score.
          </p>
        </div>
      </div>

      {data?.rankedZones.length ? (
        <div className="heatsink-table-section">
          <div className="heatsink-stage-head">
            <div>
              <strong>Top Ranked Passive-Cooling Candidate Zones</strong>
              <span className="heatsink-stage-meta">Select a row to highlight that cell on the heatmap overlay</span>
            </div>
          </div>
          <div className="suite-tool-table-wrap">
            <table className="suite-tool-table">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Cell</th>
                  <th>Classification</th>
                  <th>Potential</th>
                  <th>Fiedler v₂</th>
                  <th>Kernel Reach</th>
                  <th>Conductance φ</th>
                </tr>
              </thead>
              <tbody>
                {data.rankedZones
                  .filter((zone) => passesThreshold(zone.potentialScore, thresholdFilter))
                  .slice(0, 10)
                  .map((zone) => {
                    const isSelected = activeZone?.cellId === zone.cellId;
                    return (
                      <tr
                        key={zone.cellId}
                        className={isSelected ? "is-selected-row" : undefined}
                        onClick={() => setSelectedCellId(zone.cellId)}
                        style={{ cursor: "pointer" }}
                      >
                        <td className="tabular-nums">#{zone.rank}</td>
                        <td className="tabular-nums"><strong>Cell {zone.cellId}</strong></td>
                        <td>{zone.classification}</td>
                        <td className="tabular-nums"><strong>{zone.potentialScore.toFixed(1)}</strong> · {zone.tier}</td>
                        <td className="tabular-nums">{zone.fiedlerEntry.toFixed(4)}</td>
                        <td className="tabular-nums">{zone.heatKernelReachPct.toFixed(1)}%</td>
                        <td className="tabular-nums">{zone.conductance.toFixed(3)}</td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div className="suite-tool-callout">
        <Sigma width={18} height={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Spectral Method Boundary:</strong>{" "}
          {data?.limitations[0] ?? "Derived spectral potential ranks study cells for passive cooling feasibility checks, not calibrated temperature forecasts."}
        </div>
      </div>
    </section>
  );
}
