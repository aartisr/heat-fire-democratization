import { useEffect, useMemo, useRef, useState } from "react";
import * as d3 from "d3";
import {
  TOPOLOGY_PRESETS,
  analyzeCheegerSpectralGraph,
  buildCheegerSpectralExportPayload,
  buildThermalHeatmapField,
  classifySpectralBottleneckCluster,
  computeBottleneckThermalSummary,
  getSpectralClusterSummaries,
  sampleIdwSurfaceTemp,
  type ComputedSpectralEdge,
  type ComputedSpectralNode,
  type SpectralBottleneckClusterKey,
  type ThermalFieldPoint,
  type TopologyPresetId,
} from "../lib/cheeger-spectral-engine";
import { Sigma, Sliders, Waves } from "./legacy-icons";
import "./lab-enhancements.css";

type ProjectionMode = "force" | "spectral";
type ThermalOverlayMode = "idw" | "live-lst" | "off";

interface LiveThermalCell {
  row: number;
  col: number;
  gridRows: number;
  gridCols: number;
  tempC: number;
  isCorridor: boolean;
}

interface LiveThermalRaster {
  sensor: string;
  meanTempC: number;
  minTempC: number;
  maxTempC: number;
  cells: LiveThermalCell[];
}

interface SimNode extends d3.SimulationNodeDatum, Omit<ComputedSpectralNode, "index"> {}

interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
  weight: number;
  effectiveWeight: number;
  isBottleneckBridge?: boolean;
  isUserAdded?: boolean;
  isCutEdge: boolean;
}

function tempFillColor(surfaceTempC: number, minTempC = 30, maxTempC = 41.5): string {
  const span = Math.max(0.5, maxTempC - minTempC);
  const t = Math.max(0, Math.min(1, (surfaceTempC - minTempC) / span));
  return d3.interpolateRdYlBu(1 - t);
}

export function CheegerSpectralWorkbench() {
  const [presetId, setPresetId] = useState<TopologyPresetId>("boston-corridor");
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>("force");
  const [bridgeConductance, setBridgeConductance] = useState<number>(0.45);
  const [extraBridges, setExtraBridges] = useState<Array<{ source: string; target: string }>>([]);
  const [manualCutIndex, setManualCutIndex] = useState<number | null>(null);
  const [wireBridgeMode, setWireBridgeMode] = useState<boolean>(false);
  const [pendingSourceId, setPendingSourceId] = useState<string | null>(null);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [bottleneckTooltip, setBottleneckTooltip] = useState<{
    title: string;
    spectralGap: string;
    nodeCount: number;
    details: string;
    x: number;
    y: number;
  } | null>(null);
  const [copiedJson, setCopiedJson] = useState<boolean>(false);
  const [thermalOverlayMode, setThermalOverlayMode] = useState<ThermalOverlayMode>("idw");
  const [liveRaster, setLiveRaster] = useState<LiveThermalRaster | null>(null);
  const [visibleClusters, setVisibleClusters] = useState<Record<SpectralBottleneckClusterKey, boolean>>({
    "heat-core": true,
    "gap-seam": true,
    "cool-sink": true,
  });

  const graphSvgRef = useRef<SVGSVGElement | null>(null);
  const sweepSvgRef = useRef<SVGSVGElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragPositionsRef = useRef<Map<string, { x: number; y: number }>>(new Map());

  const analysis = useMemo(
    () =>
      analyzeCheegerSpectralGraph({
        presetId,
        bridgeConductance,
        extraBridges,
        manualCutIndex,
      }),
    [presetId, bridgeConductance, extraBridges, manualCutIndex],
  );

  const activePreset = useMemo(
    () => TOPOLOGY_PRESETS.find((item) => item.id === presetId) ?? TOPOLOGY_PRESETS[0],
    [presetId],
  );

  const inspectedNode = useMemo(() => {
    const targetId = hoveredNodeId ?? selectedNodeId;
    if (!targetId) return analysis.nodes.find((n) => n.isCutBoundaryNode) ?? analysis.nodes[0] ?? null;
    return analysis.nodes.find((n) => n.id === targetId) ?? null;
  }, [analysis.nodes, hoveredNodeId, selectedNodeId]);

  const handlePresetChange = (nextPresetId: TopologyPresetId) => {
    setPresetId(nextPresetId);
    setExtraBridges([]);
    setManualCutIndex(null);
    setPendingSourceId(null);
    setSelectedNodeId(null);
    setHoveredNodeId(null);
    dragPositionsRef.current.clear();
  };

  const clusterSummaries = useMemo(() => getSpectralClusterSummaries(analysis), [analysis]);

  const nodeClusterMap = useMemo(() => {
    const map = new Map<string, SpectralBottleneckClusterKey>();
    analysis.nodes.forEach((node) => {
      map.set(node.id, classifySpectralBottleneckCluster(node, analysis));
    });
    return map;
  }, [analysis]);

  const toggleClusterVisibility = (clusterKey: SpectralBottleneckClusterKey) => {
    setVisibleClusters((prev) => ({
      ...prev,
      [clusterKey]: !prev[clusterKey],
    }));
  };

  const showAllClusters = () => {
    setVisibleClusters({
      "heat-core": true,
      "gap-seam": true,
      "cool-sink": true,
    });
  };

  const handleResetAll = () => {
    setBridgeConductance(0.45);
    setExtraBridges([]);
    setManualCutIndex(null);
    setWireBridgeMode(false);
    setPendingSourceId(null);
    setSelectedNodeId(null);
    showAllClusters();
    dragPositionsRef.current.clear();
  };

  const thermalSummary = useMemo(() => computeBottleneckThermalSummary(analysis), [analysis]);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/cities/boston/map", { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        const src = data?.thermalSources?.[0];
        const features = src?.surfaceGeojson?.features;
        if (!Array.isArray(features) || features.length === 0) return;

        const cells: LiveThermalCell[] = [];
        for (const feat of features) {
          const props = feat?.properties;
          if (
            typeof props?.row === "number" &&
            typeof props?.col === "number" &&
            typeof props?.gridRows === "number" &&
            typeof props?.gridCols === "number" &&
            typeof props?.temp_c === "number"
          ) {
            cells.push({
              row: props.row,
              col: props.col,
              gridRows: props.gridRows,
              gridCols: props.gridCols,
              tempC: props.temp_c,
              isCorridor: Boolean(props.is_heat_corridor),
            });
          }
        }
        if (cells.length === 0) return;

        const minTempC =
          typeof src.minTempC === "number" ? src.minTempC : Math.min(...cells.map((c) => c.tempC));
        const maxTempC =
          typeof src.maxTempC === "number" ? src.maxTempC : Math.max(...cells.map((c) => c.tempC));
        const meanTempC =
          typeof src.meanTempC === "number"
            ? src.meanTempC
            : cells.reduce((sum, c) => sum + c.tempC, 0) / cells.length;

        setLiveRaster({
          sensor: typeof src.sensor === "string" ? src.sensor : "Landsat TIRS",
          meanTempC,
          minTempC,
          maxTempC,
          cells,
        });
      })
      .catch(() => {
        // Live LST overlay falls back silently to IDW surface heatmap
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const buildStructuredJsonText = () =>
    JSON.stringify(
      buildCheegerSpectralExportPayload({
        analysis,
        projectionMode,
        bridgeConductance,
        extraBridges,
        manualCutIndex,
      }),
      null,
      2,
    );

  const handleExportJson = () => {
    const jsonText = buildStructuredJsonText();
    const blob = new Blob([jsonText], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `spectral-graph-${presetId}-cut-${analysis.activeCutIndex}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(buildStructuredJsonText());
      setCopiedJson(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedJson(false), 2000);
    } catch {
      handleExportJson();
    }
  };

  // --- D3 Graph Geometry Rendering ---
  useEffect(() => {
    const svgElement = graphSvgRef.current;
    if (!svgElement) return;

    const width = 620;
    const height = 508;
    const pad = { top: 72, right: 34, bottom: 76, left: 42 };
    const innerW = width - pad.left - pad.right;
    const innerH = height - pad.top - pad.bottom;

    const svg = d3.select(svgElement);
    svg.selectAll("*").remove();

    const activeLiveRaster = thermalOverlayMode === "live-lst" && liveRaster ? liveRaster : null;
    const scaleMinTempC = activeLiveRaster ? activeLiveRaster.minTempC : 30.0;
    const scaleMaxTempC = activeLiveRaster ? activeLiveRaster.maxTempC : 41.5;

    const defs = svg.append("defs");
    defs
      .append("clipPath")
      .attr("id", "cheeger-plot-clip")
      .append("rect")
      .attr("x", pad.left)
      .attr("y", pad.top)
      .attr("width", innerW)
      .attr("height", innerH)
      .attr("rx", 4);

    const thermalGrad = defs
      .append("linearGradient")
      .attr("id", "cheeger-thermal-ramp")
      .attr("x1", "0%")
      .attr("y1", "0%")
      .attr("x2", "100%")
      .attr("y2", "0%");

    [0, 0.25, 0.5, 0.75, 1].forEach((stop) => {
      thermalGrad
        .append("stop")
        .attr("offset", `${stop * 100}%`)
        .attr("stop-color", d3.interpolateRdYlBu(1 - stop));
    });

    // Thermal surface temperature heatmap layer beneath grid & spectral edges
    const heatmapLayer = svg
      .append("g")
      .attr("class", "cheeger-thermal-heatmap")
      .attr("clip-path", "url(#cheeger-plot-clip)");

    // Background coordinate grid
    const gridGroup = svg.append("g").attr("class", "cheeger-grid-backdrop");
    for (let x = pad.left; x <= width - pad.right; x += 64) {
      gridGroup
        .append("line")
        .attr("x1", x)
        .attr("x2", x)
        .attr("y1", pad.top)
        .attr("y2", height - pad.bottom)
        .attr("stroke", thermalOverlayMode === "off" ? "#e5efed" : "rgba(15, 23, 42, 0.14)")
        .attr("stroke-width", 1);
    }
    for (let y = pad.top; y <= height - pad.bottom; y += 64) {
      gridGroup
        .append("line")
        .attr("x1", pad.left)
        .attr("x2", width - pad.right)
        .attr("y1", y)
        .attr("y2", y)
        .attr("stroke", thermalOverlayMode === "off" ? "#e5efed" : "rgba(15, 23, 42, 0.14)")
        .attr("stroke-width", 1);
    }

    const simNodes: SimNode[] = analysis.nodes.map((node) => {
      const saved = dragPositionsRef.current.get(node.id);
      return {
        ...node,
        x: saved?.x,
        y: saved?.y,
      };
    });

    const simLinks: SimLink[] = analysis.edges.map((edge: ComputedSpectralEdge) => ({
      source: edge.source,
      target: edge.target,
      weight: edge.weight,
      effectiveWeight: edge.effectiveWeight,
      isBottleneckBridge: edge.isBottleneckBridge,
      isUserAdded: edge.isUserAdded,
      isCutEdge: edge.isCutEdge,
    }));

    const v2Extent = d3.extent(simNodes, (d) => d.fiedlerV2) as [number, number];
    const v3Extent = d3.extent(simNodes, (d) => d.spectralV3) as [number, number];
    const v2Pad = Math.max(0.05, (v2Extent[1] - v2Extent[0]) * 0.16);
    const v3Pad = Math.max(0.05, (v3Extent[1] - v3Extent[0]) * 0.18);

    const xSpectral = d3
      .scaleLinear()
      .domain([v2Extent[0] - v2Pad, v2Extent[1] + v2Pad])
      .range([pad.left + 16, width - pad.right - 16]);

    const ySpectral = d3
      .scaleLinear()
      .domain([v3Extent[0] - v3Pad, v3Extent[1] + v3Pad])
      .range([height - pad.bottom - 16, pad.top + 16]);

    if (projectionMode === "spectral") {
      simNodes.forEach((node) => {
        node.x = xSpectral(node.fiedlerV2);
        node.y = ySpectral(node.spectralV3);
      });

      // Spectral axes
      svg
        .append("g")
        .attr("transform", `translate(0, ${height - pad.bottom})`)
        .call(d3.axisBottom(xSpectral).ticks(5).tickFormat((d) => Number(d).toFixed(2)))
        .selectAll("text")
        .attr("fill", "#405866")
        .attr("font-size", "10px");

      svg
        .append("g")
        .attr("transform", `translate(${pad.left}, 0)`)
        .call(d3.axisLeft(ySpectral).ticks(5).tickFormat((d) => Number(d).toFixed(2)))
        .selectAll("text")
        .attr("fill", "#405866")
        .attr("font-size", "10px");

      svg
        .append("text")
        .attr("x", pad.left + innerW / 2)
        .attr("y", height - pad.bottom + 28)
        .attr("text-anchor", "middle")
        .attr("fill", "#31545a")
        .attr("font-size", "11px")
        .attr("font-weight", "700")
        .text("Fiedler Eigenvector Coordinate v₂(i)");

      svg
        .append("text")
        .attr("transform", "rotate(-90)")
        .attr("x", -(pad.top + innerH / 2))
        .attr("y", 14)
        .attr("text-anchor", "middle")
        .attr("fill", "#31545a")
        .attr("font-size", "11px")
        .attr("font-weight", "700")
        .text("3rd Eigenvector v₃(i)");

      // Active Cheeger cut hyperplane in Fiedler space
      const activeStep = analysis.sweep[analysis.activeCutIndex - 1];
      if (activeStep) {
        const cutX = xSpectral(activeStep.fiedlerThreshold);
        svg
          .append("line")
          .attr("x1", cutX)
          .attr("x2", cutX)
          .attr("y1", pad.top)
          .attr("y2", height - pad.bottom)
          .attr("stroke", "#dc2626")
          .attr("stroke-width", 2)
          .attr("stroke-dasharray", "6 4");

        svg
          .append("text")
          .attr("x", Math.min(width - 96, Math.max(pad.left + 8, cutX + 6)))
          .attr("y", pad.top + 14)
          .attr("fill", "#b91c1c")
          .attr("font-size", "11px")
          .attr("font-weight", "700")
          .text(`Cheeger cut τ = ${activeStep.fiedlerThreshold.toFixed(3)}`);
      }
    } else {
      // Force-directed geometry seeded with deterministic spectral orientation
      simNodes.forEach((node, idx) => {
        if (node.x == null || node.y == null) {
          const clusterBias = node.partition === "S" ? -120 : 120;
          const angle = (idx / Math.max(1, simNodes.length)) * Math.PI * 2;
          node.x = width / 2 + clusterBias + Math.cos(angle) * 48;
          node.y = height / 2 + Math.sin(angle) * 65;
        }
      });

      const linkMap = new Map<string, SimNode>();
      simNodes.forEach((n) => linkMap.set(n.id, n));
      simLinks.forEach((l) => {
        if (typeof l.source === "string") l.source = linkMap.get(l.source) ?? l.source;
        if (typeof l.target === "string") l.target = linkMap.get(l.target) ?? l.target;
      });

      const simulation = d3
        .forceSimulation<SimNode>(simNodes)
        .force(
          "link",
          d3
            .forceLink<SimNode, SimLink>(simLinks)
            .id((d) => d.id)
            .distance((d) => (d.isCutEdge ? 112 - d.effectiveWeight * 36 : 58))
            .strength((d) => (d.isCutEdge ? Math.max(0.14, d.effectiveWeight * 0.55) : 0.85)),
        )
        .force("charge", d3.forceManyBody().strength(-230))
        .force(
          "x",
          d3.forceX<SimNode>((d) => (d.partition === "S" ? width * 0.31 : width * 0.69)).strength(0.24),
        )
        .force("y", d3.forceY<SimNode>(height / 2).strength(0.12))
        .force("collide", d3.forceCollide<SimNode>(22))
        .stop();

      for (let tick = 0; tick < 160; tick += 1) {
        simulation.tick();
      }

      simNodes.forEach((node) => {
        node.x = Math.max(pad.left + 14, Math.min(width - pad.right - 14, node.x ?? width / 2));
        node.y = Math.max(pad.top + 14, Math.min(height - pad.bottom - 14, node.y ?? height / 2));
      });
    }

    const nodeById = new Map(simNodes.map((n) => [n.id, n]));
    const resolveCoord = (ref: string | SimNode) =>
      typeof ref === "string" ? nodeById.get(ref) : ref;

    // Layers: cut seam casing -> links -> cut badges -> nodes
    const hullLayer = svg.append("g").attr("class", "cheeger-hulls");
    const cutCasingLayer = svg.append("g").attr("class", "cheeger-cut-casing");
    const linkLayer = svg.append("g").attr("class", "cheeger-links");
    const cutLabelLayer = svg.append("g").attr("class", "cheeger-cut-labels");
    const nodeLayer = svg.append("g").attr("class", "cheeger-nodes");

    const isNodeVisible = (nodeId: string) =>
      visibleClusters[nodeClusterMap.get(nodeId) ?? "gap-seam"];

    const isLinkVisible = (link: SimLink) => {
      const s = resolveCoord(link.source)?.id;
      const t = resolveCoord(link.target)?.id;
      return Boolean(s && t && isNodeVisible(s) && isNodeVisible(t));
    };

    const getIdwPoints = (): ThermalFieldPoint[] => {
      const visiblePts = simNodes
        .filter((n) => isNodeVisible(n.id))
        .map((n) => ({
          x: n.x ?? pad.left + innerW / 2,
          y: n.y ?? pad.top + innerH / 2,
          surfaceTempC: n.surfaceTempC,
        }));
      if (visiblePts.length >= 2) return visiblePts;
      return simNodes.map((n) => ({
        x: n.x ?? pad.left + innerW / 2,
        y: n.y ?? pad.top + innerH / 2,
        surfaceTempC: n.surfaceTempC,
      }));
    };

    const renderThermalHeatmap = () => {
      heatmapLayer.selectAll("*").remove();
      if (thermalOverlayMode === "off") return;

      if (activeLiveRaster) {
        heatmapLayer
          .selectAll("rect.lst-cell")
          .data(activeLiveRaster.cells)
          .enter()
          .append("rect")
          .attr("class", "lst-cell")
          .attr("x", (c) => pad.left + (c.col / c.gridCols) * innerW)
          .attr("y", (c) => pad.top + (c.row / c.gridRows) * innerH)
          .attr("width", (c) => innerW / c.gridCols + 0.6)
          .attr("height", (c) => innerH / c.gridRows + 0.6)
          .attr("fill", (c) => tempFillColor(c.tempC, scaleMinTempC, scaleMaxTempC))
          .attr("fill-opacity", 0.56)
          .attr("stroke", (c) => (c.isCorridor ? "#991b1b" : "none"))
          .attr("stroke-opacity", (c) => (c.isCorridor ? 0.35 : 0))
          .attr("stroke-width", 0.7);
        return;
      }

      const idwPoints = getIdwPoints();
      const field = buildThermalHeatmapField({
        points: idwPoints,
        bounds: { left: pad.left, top: pad.top, width: innerW, height: innerH },
        cols: 28,
        rows: 18,
      });

      heatmapLayer
        .selectAll("rect.idw-cell")
        .data(field.cells)
        .enter()
        .append("rect")
        .attr("class", "idw-cell")
        .attr("x", (c) => c.x)
        .attr("y", (c) => c.y)
        .attr("width", (c) => c.width)
        .attr("height", (c) => c.height)
        .attr("fill", (c) => tempFillColor(c.tempC, scaleMinTempC, scaleMaxTempC))
        .attr("fill-opacity", 0.48);

      const contourGenerator = d3
        .contours()
        .size([field.cols, field.rows])
        .thresholds([32, 34, 36, 38, 40]);

      const contourTransform = d3.geoTransform({
        point(gx: number, gy: number) {
          this.stream.point(
            pad.left + (gx / field.cols) * innerW,
            pad.top + (gy / field.rows) * innerH,
          );
        },
      });
      const contourPath = d3.geoPath(contourTransform);

      heatmapLayer
        .selectAll("path.thermal-isotherm")
        .data(contourGenerator(field.values))
        .enter()
        .append("path")
        .attr("class", "thermal-isotherm")
        .attr("d", (d) => contourPath(d) ?? "")
        .attr("fill", "none")
        .attr("stroke", (d) => (d.value >= 38 ? "#7f1d1d" : "#475569"))
        .attr("stroke-opacity", (d) => (d.value >= 38 ? 0.42 : 0.28))
        .attr("stroke-width", (d) => (d.value >= 38 ? 1.2 : 0.9))
        .attr("stroke-dasharray", "3 2");
    };

    const drawHulls = () => {
      hullLayer.selectAll("*").remove();
      const partitions: Array<{ key: "S" | "S_bar"; fill: string; stroke: string; label: string }> = [
        {
          key: "S",
          fill: thermalOverlayMode === "off" ? "rgba(220, 38, 38, 0.08)" : "rgba(220, 38, 38, 0.04)",
          stroke: "rgba(220, 38, 38, 0.48)",
          label: "Heat-Burden Partition S",
        },
        {
          key: "S_bar",
          fill: thermalOverlayMode === "off" ? "rgba(11, 98, 91, 0.08)" : "rgba(11, 98, 91, 0.04)",
          stroke: "rgba(11, 98, 91, 0.48)",
          label: "Cooling-Sink Partition S̄",
        },
      ];

      partitions.forEach((part) => {
        const pts: Array<[number, number]> = [];
        simNodes
          .filter((n) => n.partition === part.key && isNodeVisible(n.id))
          .forEach((n) => {
            const cx = n.x ?? width / 2;
            const cy = n.y ?? height / 2;
            const r = 24;
            pts.push([cx - r, cy - r], [cx + r, cy - r], [cx + r, cy + r], [cx - r, cy + r]);
          });
        if (pts.length >= 3) {
          const hull = d3.polygonHull(pts);
          if (hull) {
            const pathGen = d3.line<[number, number]>().curve(d3.curveCatmullRomClosed.alpha(0.65));
            hullLayer
              .append("path")
              .attr("d", pathGen(hull) ?? "")
              .attr("fill", part.fill)
              .attr("stroke", part.stroke)
              .attr("stroke-width", 1.6);
          }
        }
      });
    };

    const cutLinks = simLinks.filter((d) => d.isCutEdge);

    // High-contrast white casing under Cheeger bottleneck cut edges so cuts stand out cleanly over thermal heatmap
    const cutCasingSelection = cutCasingLayer
      .selectAll("line.cut-casing")
      .data(cutLinks)
      .enter()
      .append("line")
      .attr("class", "cut-casing")
      .attr("stroke", "#ffffff")
      .attr("stroke-linecap", "round")
      .attr("stroke-width", (d) => Math.max(4.8, d.effectiveWeight * 6.8))
      .attr("stroke-opacity", (d) => (isLinkVisible(d) ? 0.86 : 0))
      .style("pointer-events", "none");

    const linkSelection = linkLayer
      .selectAll("line")
      .data(simLinks)
      .enter()
      .append("line")
      .attr("stroke", (d) => {
        if (d.isCutEdge) return "#dc2626";
        if (d.isUserAdded) return "#0d9488";
        return thermalOverlayMode === "off" ? "#94a3b8" : "#475569";
      })
      .attr("stroke-width", (d) => (d.isCutEdge ? Math.max(2.4, d.effectiveWeight * 5.2) : Math.max(1.3, d.effectiveWeight * 2.8)))
      .attr("stroke-dasharray", (d) => (d.isCutEdge ? "6 4" : d.isUserAdded ? "3 2" : null))
      .attr("stroke-opacity", (d) => {
        if (!isLinkVisible(d)) return 0;
        if (hoveredNodeId) {
          const s = resolveCoord(d.source)?.id;
          const t = resolveCoord(d.target)?.id;
          if (s !== hoveredNodeId && t !== hoveredNodeId) return 0.22;
        }
        return d.isCutEdge ? 0.98 : 0.72;
      })
      .style("pointer-events", (d) => (isLinkVisible(d) ? "auto" : "none"));

    const showThermalJump = thermalOverlayMode !== "off";
    const cutLabelSelection = cutLabelLayer
      .selectAll("g.cut-badge")
      .data(cutLinks)
      .enter()
      .append("g")
      .attr("class", "cut-badge")
      .attr("opacity", (d) => (isLinkVisible(d) ? 1 : 0))
      .style("pointer-events", (d) => (isLinkVisible(d) ? "auto" : "none"));

    cutLabelSelection
      .append("rect")
      .attr("x", showThermalJump ? -33 : -18)
      .attr("y", -9)
      .attr("width", showThermalJump ? 66 : 36)
      .attr("height", 18)
      .attr("rx", 5)
      .attr("fill", "#fff5f5")
      .attr("fill-opacity", 0.95)
      .attr("stroke", "#dc2626")
      .attr("stroke-width", 1.1);

    cutLabelSelection
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "0.34em")
      .attr("fill", "#991b1b")
      .attr("font-size", "8.8px")
      .attr("font-weight", "700")
      .text((d) => {
        if (!showThermalJump) return `w=${d.effectiveWeight.toFixed(2)}`;
        const s = resolveCoord(d.source);
        const t = resolveCoord(d.target);
        const deltaT = Math.abs((s?.surfaceTempC ?? 0) - (t?.surfaceTempC ?? 0));
        return `w=${d.effectiveWeight.toFixed(2)} · Δ${deltaT.toFixed(1)}°`;
      });

    cutLabelSelection
      .on("mouseenter", (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        setBottleneckTooltip({
          title: "Cheeger Bottleneck Seam (∂S)",
          spectralGap: `λ₂ = ${analysis.lambda2.toFixed(4)} · h(G) = ${analysis.cheegerConstant.toFixed(3)}`,
          nodeCount: cutLinks.length,
          details: `Active cut edges carrying peak thermal gradient ΔT = ${thermalSummary.maxCutDeltaTempC.toFixed(1)}°C`,
          x: mx,
          y: my,
        });
      })
      .on("mousemove", (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        setBottleneckTooltip((prev) => (prev ? { ...prev, x: mx, y: my } : null));
      })
      .on("mouseleave", () => {
        setBottleneckTooltip(null);
      });

    const updatePositions = () => {
      drawHulls();
      cutCasingSelection
        .attr("x1", (d) => resolveCoord(d.source)?.x ?? 0)
        .attr("y1", (d) => resolveCoord(d.source)?.y ?? 0)
        .attr("x2", (d) => resolveCoord(d.target)?.x ?? 0)
        .attr("y2", (d) => resolveCoord(d.target)?.y ?? 0);

      linkSelection
        .attr("x1", (d) => resolveCoord(d.source)?.x ?? 0)
        .attr("y1", (d) => resolveCoord(d.source)?.y ?? 0)
        .attr("x2", (d) => resolveCoord(d.target)?.x ?? 0)
        .attr("y2", (d) => resolveCoord(d.target)?.y ?? 0);

      cutLabelSelection.attr("transform", (d) => {
        const s = resolveCoord(d.source);
        const t = resolveCoord(d.target);
        const mx = ((s?.x ?? 0) + (t?.x ?? 0)) / 2;
        const my = ((s?.y ?? 0) + (t?.y ?? 0)) / 2;
        return `translate(${mx}, ${my})`;
      });

      nodeGroups.attr("transform", (d) => `translate(${d.x ?? 0}, ${d.y ?? 0})`);
    };

    const nodeGroups = nodeLayer
      .selectAll("g.spectral-node")
      .data(simNodes)
      .enter()
      .append("g")
      .attr("class", "spectral-node")
      .attr("opacity", (d) => (isNodeVisible(d.id) ? 1 : 0))
      .style("pointer-events", (d) => (isNodeVisible(d.id) ? "all" : "none"))
      .style("cursor", wireBridgeMode ? "crosshair" : projectionMode === "force" ? "grab" : "pointer")
      .on("mouseenter", (event: MouseEvent, d) => {
        if (!isNodeVisible(d.id)) return;
        setHoveredNodeId(d.id);
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        const clusterKey = nodeClusterMap.get(d.id) ?? "gap-seam";
        const matchedSummary = clusterSummaries.find((c) => c.key === clusterKey);
        setBottleneckTooltip({
          title: `Block ${d.id}: ${d.label}`,
          spectralGap: `v₂ = ${d.fiedlerV2.toFixed(3)} (λ₂ = ${analysis.lambda2.toFixed(4)})`,
          nodeCount: matchedSummary?.count ?? 1,
          details: `Surface Temp = ${d.surfaceTempC.toFixed(1)}°C · ${d.isCutBoundaryNode ? "On bottleneck seam ∂S" : "Cluster node"}`,
          x: mx,
          y: my,
        });
      })
      .on("mousemove", (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        setBottleneckTooltip((prev) => (prev ? { ...prev, x: mx, y: my } : null));
      })
      .on("mouseleave", () => {
        setHoveredNodeId(null);
        setBottleneckTooltip(null);
      })
      .on("click", (_event, d) => {
        if (!isNodeVisible(d.id)) return;
        if (wireBridgeMode) {
          if (!pendingSourceId) {
            setPendingSourceId(d.id);
          } else if (pendingSourceId !== d.id) {
            setExtraBridges((prev) => {
              const duplicate = prev.some(
                (b) =>
                  (b.source === pendingSourceId && b.target === d.id) ||
                  (b.source === d.id && b.target === pendingSourceId),
              );
              if (duplicate) return prev;
              return [...prev, { source: pendingSourceId, target: d.id }];
            });
            setPendingSourceId(null);
            setWireBridgeMode(false);
          } else {
            setPendingSourceId(null);
          }
          return;
        }
        setSelectedNodeId(d.id);
      });

    // Outer halo for bottleneck boundary nodes or pending wiring selection
    nodeGroups
      .append("circle")
      .attr("r", (d) => (d.id === pendingSourceId || d.id === selectedNodeId ? 19 : d.isCutBoundaryNode ? 17 : 14))
      .attr("fill", "none")
      .attr("stroke", (d) => {
        if (d.id === pendingSourceId) return "#0d9488";
        if ((nodeClusterMap.get(d.id) ?? "gap-seam") === "gap-seam") return "#d97706";
        if (d.id === selectedNodeId) return "#0f172a";
        return "transparent";
      })
      .attr("stroke-width", (d) => (d.id === pendingSourceId ? 2.6 : 1.8))
      .attr("stroke-dasharray", (d) => (d.isCutBoundaryNode && d.id !== pendingSourceId ? "3 2" : null));

    nodeGroups
      .append("circle")
      .attr("r", 13)
      .attr("fill", (d) => tempFillColor(d.surfaceTempC))
      .attr("stroke", (d) => {
        const key = nodeClusterMap.get(d.id) ?? "gap-seam";
        if (key === "gap-seam") return "#b45309";
        return d.partition === "S" ? "#991b1b" : "#0b625b";
      })
      .attr("stroke-width", 2.2);

    nodeGroups
      .append("text")
      .attr("text-anchor", "middle")
      .attr("dy", "0.34em")
      .attr("fill", "#0f172a")
      .attr("font-size", "9px")
      .attr("font-weight", "800")
      .text((d) => d.id);

    nodeGroups
      .append("text")
      .attr("text-anchor", "middle")
      .attr("y", 23)
      .attr("fill", "#334155")
      .attr("font-size", "9.5px")
      .attr("font-weight", "600")
      .text((d) => d.label);

    if (projectionMode === "force" && !wireBridgeMode) {
      const dragBehavior = d3
        .drag<SVGGElement, SimNode>()
        .on("drag", (event, d) => {
          d.x = Math.max(pad.left + 14, Math.min(width - pad.right - 14, event.x));
          d.y = Math.max(pad.top + 14, Math.min(height - pad.bottom - 14, event.y));
          dragPositionsRef.current.set(d.id, { x: d.x, y: d.y });
          updatePositions();
        })
        .on("end", () => {
          if (thermalOverlayMode === "idw") {
            renderThermalHeatmap();
          }
        });
      nodeGroups.call(dragBehavior);
    }

    // Interactive D3 Legend keyed by Spectral Gap Cluster
    const activeCount = clusterSummaries.filter((c) => visibleClusters[c.key]).length;
    const legendGroup = svg
      .append("g")
      .attr("class", "cheeger-d3-legend")
      .attr("aria-label", "Interactive bottleneck cluster visibility legend");

    legendGroup
      .append("rect")
      .attr("x", 12)
      .attr("y", 8)
      .attr("width", 596)
      .attr("height", 54)
      .attr("rx", 10)
      .attr("fill", "#f8fcfb")
      .attr("stroke", "#d4e5e1")
      .attr("stroke-width", 1);

    legendGroup
      .append("text")
      .attr("x", 22)
      .attr("y", 22)
      .attr("fill", "#31545a")
      .attr("font-size", "10px")
      .attr("font-weight", "700")
      .text(`Bottleneck Clusters by Spectral Gap (λ₂ = ${analysis.lambda2.toFixed(4)})`);

    if (activeCount < clusterSummaries.length) {
      const resetBtn = legendGroup
        .append("g")
        .attr("role", "button")
        .attr("tabindex", "0")
        .style("cursor", "pointer")
        .on("click", () => showAllClusters())
        .on("keydown", (event: KeyboardEvent) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            showAllClusters();
          }
        });

      resetBtn
        .append("text")
        .attr("x", 598)
        .attr("y", 22)
        .attr("text-anchor", "end")
        .attr("fill", "#0b625b")
        .attr("font-size", "10px")
        .attr("font-weight", "700")
        .text(`Show all (${activeCount}/3 visible)`);
    } else {
      legendGroup
        .append("text")
        .attr("x", 598)
        .attr("y", 22)
        .attr("text-anchor", "end")
        .attr("fill", "#405866")
        .attr("font-size", "10px")
        .attr("font-weight", "600")
        .text("Click cluster to toggle visibility (3/3)");
    }

    const legendItems = legendGroup
      .selectAll("g.d3-legend-item")
      .data(clusterSummaries)
      .enter()
      .append("g")
      .attr("class", "d3-legend-item")
      .attr("transform", (_d, idx) => `translate(${22 + idx * 195}, 29)`)
      .attr("role", "button")
      .attr("tabindex", "0")
      .attr("aria-pressed", (d) => (visibleClusters[d.key] ? "true" : "false"))
      .attr(
        "aria-label",
        (d) => `${d.label}: ${d.count} blocks, ${d.spectralGapBadge}. ${visibleClusters[d.key] ? "Visible" : "Hidden"}`,
      )
      .style("cursor", "pointer")
      .on("click", (_event, d) => toggleClusterVisibility(d.key))
      .on("keydown", (event: KeyboardEvent, d) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggleClusterVisibility(d.key);
        }
      })
      .on("mouseenter", (event: MouseEvent, d) => {
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        setBottleneckTooltip({
          title: d.label,
          spectralGap: d.spectralGapBadge + ` (λ₂ = ${analysis.lambda2.toFixed(4)})`,
          nodeCount: d.count,
          details: `Mean Fiedler v₂ = ${d.meanFiedlerV2.toFixed(3)} · Gap margin = ${d.meanGapMargin.toFixed(3)}`,
          x: mx,
          y: my,
        });
      })
      .on("mousemove", (event: MouseEvent) => {
        const [mx, my] = d3.pointer(event, graphSvgRef.current);
        setBottleneckTooltip((prev) => (prev ? { ...prev, x: mx, y: my } : null));
      })
      .on("mouseleave", () => {
        setBottleneckTooltip(null);
      });

    legendItems
      .append("rect")
      .attr("width", 186)
      .attr("height", 26)
      .attr("rx", 6)
      .attr("fill", (d) => (visibleClusters[d.key] ? "#ffffff" : "#f1f5f9"))
      .attr("stroke", (d) => (visibleClusters[d.key] ? d.color : "#cbd5e1"))
      .attr("stroke-width", (d) => (visibleClusters[d.key] ? 1.4 : 1))
      .attr("opacity", (d) => (visibleClusters[d.key] ? 1 : 0.72));

    legendItems
      .append("rect")
      .attr("x", 8)
      .attr("y", 8)
      .attr("width", 10)
      .attr("height", 10)
      .attr("rx", 2)
      .attr("fill", (d) => (visibleClusters[d.key] ? d.color : "transparent"))
      .attr("stroke", (d) => d.color)
      .attr("stroke-width", 1.6);

    legendItems
      .append("text")
      .attr("x", 23)
      .attr("y", 16.5)
      .attr("fill", (d) => (visibleClusters[d.key] ? "#102033" : "#64748b"))
      .attr("font-size", "10px")
      .attr("font-weight", "700")
      .style("text-decoration", (d) => (visibleClusters[d.key] ? "none" : "line-through"))
      .text((d) => `${d.shortLabel} (${d.count})`);

    legendItems
      .append("text")
      .attr("x", 178)
      .attr("y", 16.5)
      .attr("text-anchor", "end")
      .attr("fill", (d) => (visibleClusters[d.key] ? "#405866" : "#94a3b8"))
      .attr("font-size", "9px")
      .attr("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace")
      .attr("font-weight", "600")
      .text((d) => (visibleClusters[d.key] ? d.spectralGapBadge : "Hidden"));

    legendItems
      .append("title")
      .text(
        (d) =>
          `${d.label} · ${d.count} blocks · mean v₂=${d.meanFiedlerV2.toFixed(3)} · mean |v₂−τ|=${d.meanGapMargin.toFixed(3)}. Click to ${visibleClusters[d.key] ? "hide" : "show"}.`,
      );

    // Calibrated Bottom D3 Thermal Colorbar Legend & Live Thermal Probe
    const thermalLegendGroup = svg
      .append("g")
      .attr("class", "cheeger-thermal-colorbar")
      .attr("aria-label", "Urban surface temperature color scale");

    thermalLegendGroup
      .append("rect")
      .attr("x", 12)
      .attr("y", 468)
      .attr("width", 596)
      .attr("height", 30)
      .attr("rx", 8)
      .attr("fill", "#f8fcfb")
      .attr("stroke", "#d4e5e1")
      .attr("stroke-width", 1);

    if (thermalOverlayMode === "off") {
      thermalLegendGroup
        .append("text")
        .attr("x", 22)
        .attr("y", 487)
        .attr("fill", "#405866")
        .attr("font-size", "10px")
        .attr("font-weight", "600")
        .text("Thermal surface heatmap: Off (topology-only view)");
    } else {
      const midTempC = (scaleMinTempC + scaleMaxTempC) / 2;
      thermalLegendGroup
        .append("text")
        .attr("x", 22)
        .attr("y", 486.5)
        .attr("fill", "#31545a")
        .attr("font-size", "10px")
        .attr("font-weight", "700")
        .text(activeLiveRaster ? "Boston LST (°C)" : "Surface Temp (°C)");

      thermalLegendGroup
        .append("rect")
        .attr("x", 126)
        .attr("y", 475)
        .attr("width", 172)
        .attr("height", 9)
        .attr("rx", 3)
        .attr("fill", "url(#cheeger-thermal-ramp)")
        .attr("stroke", "#cbd5e1")
        .attr("stroke-width", 0.6);

      thermalLegendGroup
        .append("text")
        .attr("x", 126)
        .attr("y", 494)
        .attr("fill", "#1d4ed8")
        .attr("font-size", "9px")
        .attr("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace")
        .attr("font-weight", "700")
        .text(`${scaleMinTempC.toFixed(1)}°C`);

      thermalLegendGroup
        .append("text")
        .attr("x", 212)
        .attr("y", 494)
        .attr("text-anchor", "middle")
        .attr("fill", "#475569")
        .attr("font-size", "9px")
        .attr("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace")
        .attr("font-weight", "600")
        .text(`${midTempC.toFixed(1)}°C`);

      thermalLegendGroup
        .append("text")
        .attr("x", 298)
        .attr("y", 494)
        .attr("text-anchor", "end")
        .attr("fill", "#b91c1c")
        .attr("font-size", "9px")
        .attr("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace")
        .attr("font-weight", "700")
        .text(`${scaleMaxTempC.toFixed(1)}°C`);

      const defaultProbeText = `Cut ΔT max ${thermalSummary.maxCutDeltaTempC.toFixed(1)}°C · Move cursor to probe`;
      const probeText = thermalLegendGroup
        .append("text")
        .attr("x", 598)
        .attr("y", 486.5)
        .attr("text-anchor", "end")
        .attr("fill", "#102033")
        .attr("font-size", "10px")
        .attr("font-family", "ui-monospace, SFMono-Regular, Menlo, monospace")
        .attr("font-weight", "700")
        .text(defaultProbeText);

      svg
        .on("mousemove", (event: MouseEvent) => {
          const [mx, my] = d3.pointer(event, svgElement);
          if (mx < pad.left || mx > pad.left + innerW || my < pad.top || my > pad.top + innerH) {
            return;
          }
          if (activeLiveRaster) {
            const normCol = ((mx - pad.left) / innerW) * (activeLiveRaster.cells[0]?.gridCols ?? 32);
            const normRow = ((my - pad.top) / innerH) * (activeLiveRaster.cells[0]?.gridRows ?? 32);
            let nearest = activeLiveRaster.cells[0];
            let bestDist = Infinity;
            for (const c of activeLiveRaster.cells) {
              const dist = (c.col + 0.5 - normCol) ** 2 + (c.row + 0.5 - normRow) ** 2;
              if (dist < bestDist) {
                bestDist = dist;
                nearest = c;
              }
            }
            if (nearest) {
              probeText.text(
                `LST Probe: ${nearest.tempC.toFixed(1)}°C${nearest.isCorridor ? " (Heat Corridor)" : ""}`,
              );
            }
          } else {
            const tempC = sampleIdwSurfaceTemp(mx, my, getIdwPoints());
            probeText.text(`Thermal Probe: ${tempC.toFixed(1)}°C (IDW)`);
          }
        })
        .on("mouseleave", () => {
          probeText.text(defaultProbeText);
        });
    }

    renderThermalHeatmap();
    updatePositions();
  }, [
    analysis,
    clusterSummaries,
    hoveredNodeId,
    liveRaster,
    nodeClusterMap,
    pendingSourceId,
    projectionMode,
    selectedNodeId,
    thermalOverlayMode,
    thermalSummary.maxCutDeltaTempC,
    visibleClusters,
    wireBridgeMode,
  ]);

  // --- D3 Cheeger Sweep Conductance Curve ---
  useEffect(() => {
    const svgElement = sweepSvgRef.current;
    if (!svgElement) return;

    const width = 460;
    const height = 270;
    const margin = { top: 24, right: 20, bottom: 38, left: 48 };
    const innerW = width - margin.left - margin.right;
    const innerH = height - margin.top - margin.bottom;

    const svg = d3.select(svgElement);
    svg.selectAll("*").remove();

    const g = svg.append("g").attr("transform", `translate(${margin.left}, ${margin.top})`);

    const sweep = analysis.sweep;
    const maxPhi = Math.max(
      0.5,
      d3.max(sweep, (d) => d.conductance) ?? 0.5,
      analysis.cheegerLowerBound * 1.4,
    );

    const xScale = d3
      .scaleLinear()
      .domain([1, Math.max(2, sweep.length)])
      .range([0, innerW]);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxPhi * 1.12])
      .range([innerH, 0]);

    // Horizontal gridlines
    g.append("g")
      .selectAll("line")
      .data(yScale.ticks(4))
      .enter()
      .append("line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", (d) => yScale(d))
      .attr("y2", (d) => yScale(d))
      .attr("stroke", "#e5efed")
      .attr("stroke-dasharray", "3 3");

    g.append("g")
      .attr("transform", `translate(0, ${innerH})`)
      .call(d3.axisBottom(xScale).ticks(Math.min(8, sweep.length)).tickFormat((d) => `k=${d}`))
      .selectAll("text")
      .attr("fill", "#405866")
      .attr("font-size", "10px");

    g.append("g")
      .call(d3.axisLeft(yScale).ticks(4).tickFormat((d) => Number(d).toFixed(2)))
      .selectAll("text")
      .attr("fill", "#405866")
      .attr("font-size", "10px");

    // Cheeger lower bound line (lambda2 / 2)
    const lowerY = yScale(analysis.cheegerLowerBound);
    g.append("line")
      .attr("x1", 0)
      .attr("x2", innerW)
      .attr("y1", lowerY)
      .attr("y2", lowerY)
      .attr("stroke", "#0284c7")
      .attr("stroke-width", 1.5)
      .attr("stroke-dasharray", "4 4");

    g.append("text")
      .attr("x", innerW - 4)
      .attr("y", Math.max(12, lowerY - 5))
      .attr("text-anchor", "end")
      .attr("fill", "#0369a1")
      .attr("font-size", "10px")
      .attr("font-weight", "700")
      .text(`λ₂/2 = ${analysis.cheegerLowerBound.toFixed(3)}`);

    // Area and line for sweep conductance phi(S_k)
    const area = d3
      .area<(typeof sweep)[number]>()
      .x((d) => xScale(d.k))
      .y0(innerH)
      .y1((d) => yScale(d.conductance))
      .curve(d3.curveMonotoneX);

    const line = d3
      .line<(typeof sweep)[number]>()
      .x((d) => xScale(d.k))
      .y((d) => yScale(d.conductance))
      .curve(d3.curveMonotoneX);

    g.append("path")
      .datum(sweep)
      .attr("d", area)
      .attr("fill", "rgba(11, 98, 91, 0.1)");

    g.append("path")
      .datum(sweep)
      .attr("d", line)
      .attr("fill", "none")
      .attr("stroke", "#0b625b")
      .attr("stroke-width", 2.4);

    // Interactive sweep points
    const points = g
      .selectAll("circle.sweep-pt")
      .data(sweep)
      .enter()
      .append("circle")
      .attr("class", "sweep-pt")
      .attr("cx", (d) => xScale(d.k))
      .attr("cy", (d) => yScale(d.conductance))
      .attr("r", (d) => (d.k === analysis.activeCutIndex ? 6.5 : d.k === analysis.optimalCutIndex ? 5.5 : 4))
      .attr("fill", (d) => {
        if (d.k === analysis.activeCutIndex) return "#dc2626";
        if (d.k === analysis.optimalCutIndex) return "#0b625b";
        return "#ffffff";
      })
      .attr("stroke", (d) => (d.k === analysis.activeCutIndex ? "#ffffff" : "#0b625b"))
      .attr("stroke-width", 2)
      .attr("opacity", (d) => {
        const key = nodeClusterMap.get(d.cutNodeId) ?? "gap-seam";
        return visibleClusters[key] ? 1 : 0.25;
      })
      .style("cursor", "pointer")
      .on("click", (_event, d) => {
        setManualCutIndex(d.k === analysis.optimalCutIndex ? null : d.k);
      });

    points
      .append("title")
      .text(
        (d) =>
          `Cut k=${d.k} (${d.cutNodeLabel}): φ(S)=${d.conductance.toFixed(4)} | cut=${d.cutWeight.toFixed(2)} | vol(S)=${d.volS.toFixed(2)}`,
      );

    // Annotate active cut
    const activePoint = sweep[analysis.activeCutIndex - 1];
    if (activePoint) {
      const ax = xScale(activePoint.k);
      const ay = yScale(activePoint.conductance);
      g.append("line")
        .attr("x1", ax)
        .attr("x2", ax)
        .attr("y1", ay)
        .attr("y2", innerH)
        .attr("stroke", "#dc2626")
        .attr("stroke-width", 1.2)
        .attr("stroke-dasharray", "3 3");

      g.append("text")
        .attr("x", Math.min(innerW - 8, Math.max(8, ax)))
        .attr("y", Math.max(12, ay - 11))
        .attr("text-anchor", ax > innerW * 0.72 ? "end" : ax < innerW * 0.25 ? "start" : "middle")
        .attr("fill", "#991b1b")
        .attr("font-size", "10.5px")
        .attr("font-weight", "700")
        .text(
          `${analysis.activeCutIndex === analysis.optimalCutIndex ? "h(G)" : "φ(S)"} = ${activePoint.conductance.toFixed(3)}`,
        );
    }
  }, [analysis, nodeClusterMap, visibleClusters]);

  const sortedNodes = useMemo(
    () => [...analysis.nodes].sort((a, b) => a.rank - b.rank),
    [analysis.nodes],
  );

  return (
    <section className="panel-card cheeger-workbench-card" aria-label="Interactive D3 Spectral Graph Geometry and Cheeger Bottleneck Explorer">
      <div className="spectral-d3-header">
        <div className="spectral-d3-title-group">
          <div className="spectral-d3-icon-badge" aria-hidden="true">
            <Waves width={20} height={20} />
          </div>
          <div>
            <span className="eyebrow">D3 Spectral Geometry · Cheeger Constant &amp; Bottleneck Cuts</span>
            <h2 className="spectral-d3-title">Spectral Graph Geometry &amp; Cheeger Bottleneck Explorer</h2>
            <p className="cooling-icons-subtitle">
              Computes the symmetric normalized Laplacian L<sub>sym</sub> in real time, embeds urban blocks by Fiedler eigenvectors, and traces the Cheeger sweep conductance φ(S) across bottleneck seams.
            </p>
          </div>
        </div>
        <div className="cheeger-header-actions">
          <div className="spectral-mode-switch" role="group" aria-label="Surface temperature heatmap overlay">
            <button
              type="button"
              onClick={() => setThermalOverlayMode("idw")}
              className={`spectral-mode-btn ${thermalOverlayMode === "idw" ? "is-active" : ""}`}
            >
              Thermal Heatmap
            </button>
            {liveRaster ? (
              <button
                type="button"
                onClick={() => setThermalOverlayMode("live-lst")}
                className={`spectral-mode-btn ${thermalOverlayMode === "live-lst" ? "is-active" : ""}`}
                title={`Observed Boston ${liveRaster.sensor}`}
              >
                Live Boston LST
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setThermalOverlayMode("off")}
              className={`spectral-mode-btn ${thermalOverlayMode === "off" ? "is-active" : ""}`}
            >
              Off
            </button>
          </div>
          <div className="spectral-mode-switch" role="group" aria-label="Graph projection mode">
            <button
              type="button"
              onClick={() => setProjectionMode("force")}
              className={`spectral-mode-btn ${projectionMode === "force" ? "is-active" : ""}`}
            >
              Force Topology
            </button>
            <button
              type="button"
              onClick={() => setProjectionMode("spectral")}
              className={`spectral-mode-btn ${projectionMode === "spectral" ? "is-active" : ""}`}
            >
              Spectral (v₂, v₃)
            </button>
          </div>
          <button type="button" className="button-link secondary" onClick={handleExportJson}>
            Export JSON
          </button>
          <button type="button" className="button-link secondary" onClick={handleCopyJson}>
            {copiedJson ? "Copied JSON" : "Copy JSON"}
          </button>
          <button type="button" className="button-link secondary" onClick={handleResetAll}>
            Reset
          </button>
        </div>
      </div>

      {/* Precision Telemetry Strip */}
      <div className="suite-tool-stats cheeger-kpi-strip" aria-label="Cheeger spectral telemetry">
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Cheeger Constant h(G)</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {analysis.cheegerConstant.toFixed(4)}
          </strong>
          <span className="suite-tool-stat-note">
            Optimal sweep cut at k* = {analysis.optimalCutIndex}
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Fiedler Spectral Gap (λ₂)</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {analysis.lambda2.toFixed(4)}
          </strong>
          <span className="suite-tool-stat-note tabular-nums">
            {analysis.cheegerLowerBound.toFixed(3)} ≤ h ≤ {analysis.cheegerUpperBound.toFixed(3)} ({analysis.inequalityHolds ? "Cheeger bound holds" : "Boundary check"})
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Active Cut Conductance φ(S)</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {analysis.activeCutConductance.toFixed(4)}
          </strong>
          <span className="suite-tool-stat-note tabular-nums">
            {analysis.activeCutEdgeCount} cut edges · Σw = {analysis.activeCutWeight.toFixed(2)} · Max ΔT = {thermalSummary.maxCutDeltaTempC.toFixed(1)}°C
          </span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Partition Balance (S vs S̄)</span>
          <strong className="suite-tool-stat-value tabular-nums">
            {analysis.activeCutIndex} / {analysis.nodes.length - analysis.activeCutIndex} nodes
          </strong>
          <span className="suite-tool-stat-note tabular-nums">
            vol(S) = {analysis.activeVolS.toFixed(1)} · vol(S̄) = {analysis.activeVolSBar.toFixed(1)}
          </span>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="cheeger-controls-grid">
        <div className="cheeger-preset-group">
          <label htmlFor="cheeger-topology-select" className="heatsink-group-label">
            Urban graph topology
          </label>
          <select
            id="cheeger-topology-select"
            value={presetId}
            onChange={(e) => handlePresetChange(e.target.value as TopologyPresetId)}
            className="cheeger-select"
          >
            {TOPOLOGY_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          <small className="cheeger-helper-copy">{activePreset.subtitle}</small>
        </div>

        <div className="cheeger-slider-group">
          <label htmlFor="cheeger-bridge-slider" className="spectral-slider-label">
            <strong>
              <Sliders width={15} height={15} />
              Seam Bridge Conductance (γ): <code className="tabular-nums">{bridgeConductance.toFixed(2)}</code>
            </strong>
            <small>Modulates corridor edge weights crossing the heat-to-cooling bottleneck.</small>
          </label>
          <input
            id="cheeger-bridge-slider"
            type="range"
            min="0.05"
            max="1.0"
            step="0.05"
            value={bridgeConductance}
            onChange={(e) => setBridgeConductance(parseFloat(e.target.value))}
            className="spectral-slider-input"
          />
        </div>

        <div className="cheeger-wire-actions">
          <button
            type="button"
            className={`button-link ${wireBridgeMode ? "" : "secondary"}`}
            onClick={() => {
              setWireBridgeMode((prev) => !prev);
              setPendingSourceId(null);
            }}
          >
            {wireBridgeMode
              ? pendingSourceId
                ? `Select target node (from ${pendingSourceId})`
                : "Click 2 nodes to bridge"
              : "+ Add cooling bridge"}
          </button>
          {extraBridges.length > 0 ? (
            <button
              type="button"
              className="button-link secondary"
              onClick={() => setExtraBridges([])}
            >
              Clear bridges ({extraBridges.length})
            </button>
          ) : null}
          {manualCutIndex !== null && manualCutIndex !== analysis.optimalCutIndex ? (
            <button
              type="button"
              className="button-link secondary"
              onClick={() => setManualCutIndex(null)}
            >
              Snap to optimal h(G)
            </button>
          ) : null}
        </div>
      </div>

      {/* Main Dual D3 Canvas */}
      <div className="cheeger-d3-split">
        <div className="spectral-panel cheeger-graph-panel">
          <div className="spectral-panel-head">
            <h3>
              {projectionMode === "force"
                ? "Graph Topology & Bottleneck Cut Edges (∂S)"
                : "Fiedler Spectral Embedding (v₂, v₃)"}
            </h3>
            <span className="spectral-panel-tag">
              {projectionMode === "force" ? "Drag nodes · Hover to inspect" : "Exact eigenvector geometry"}
            </span>
          </div>
          <div className="spectral-svg-stage cheeger-svg-frame" style={{ position: "relative" }}>
            <svg
              ref={graphSvgRef}
              viewBox="0 0 620 508"
              role="img"
              aria-label="Interactive D3 spectral graph geometry mapping Cheeger bottleneck cut edges onto an urban surface temperature heatmap"
            />
            {bottleneckTooltip ? (
              <div
                className="cheeger-bottleneck-tooltip"
                style={{
                  position: "absolute",
                  left: `${Math.min(Math.max(12, bottleneckTooltip.x), 460)}px`,
                  top: `${Math.max(12, bottleneckTooltip.y - 82)}px`,
                  pointerEvents: "none",
                  zIndex: 40,
                  padding: "10px 14px",
                  borderRadius: "12px",
                  background: "rgba(15, 23, 42, 0.94)",
                  backdropFilter: "blur(8px)",
                  color: "#f8fafc",
                  fontSize: "12px",
                  boxShadow: "0 12px 32px rgba(0,0,0,0.32)",
                  border: "1px solid rgba(255,255,255,0.2)",
                  maxWidth: "280px",
                }}
              >
                <div style={{ fontWeight: 800, color: "#93fdff", marginBottom: "3px" }}>
                  {bottleneckTooltip.title}
                </div>
                <div style={{ fontFamily: "ui-monospace, monospace", fontSize: "11px", marginBottom: "2px" }}>
                  Spectral Gap: {bottleneckTooltip.spectralGap}
                </div>
                <div style={{ fontFamily: "ui-monospace, monospace", fontSize: "11px", color: "#cbd5e1" }}>
                  Cluster Nodes: <strong>{bottleneckTooltip.nodeCount}</strong> blocks
                </div>
                <div style={{ fontSize: "10.5px", color: "#94a3b8", marginTop: "4px", lineHeight: 1.35 }}>
                  {bottleneckTooltip.details}
                </div>
              </div>
            ) : null}
          </div>
          <div className="spectral-legend-row tabular-nums">
            <span>
              Clusters visible: {clusterSummaries.filter((c) => visibleClusters[c.key]).length}/3
            </span>
            <span aria-hidden="true">·</span>
            <span>Hot−Cool divide: {thermalSummary.thermalDivideC >= 0 ? "+" : ""}{thermalSummary.thermalDivideC.toFixed(1)}°C</span>
            <span aria-hidden="true">·</span>
            <span>Cut edges: {analysis.activeCutEdgeCount}</span>
            <span aria-hidden="true">·</span>
            <span>Added bridges: {extraBridges.length}</span>
          </div>
        </div>

        <div className="cheeger-side-column">
          <div className="spectral-panel">
            <div className="spectral-panel-head">
              <h3>Cheeger Sweep Conductance φ(Sₖ)</h3>
              <span className="spectral-panel-tag">Click a point to move cut</span>
            </div>
            <div className="spectral-svg-stage">
              <svg
                ref={sweepSvgRef}
                viewBox="0 0 460 270"
                role="img"
                aria-label="D3 line chart of Cheeger sweep conductance phi(S_k) across Fiedler ordering"
              />
            </div>
            <p className="spectral-panel-note">
              Nodes are ordered by Fiedler vector <code>v₂</code>. Every point tests a prefix partition{" "}
              <code>Sₖ</code>; the lowest point defines the Cheeger bottleneck constant <code>h(G)</code>.
            </p>
          </div>

          {inspectedNode ? (
            <div className="spectral-panel cheeger-node-inspector" aria-live="polite">
              <div className="heatsink-inspector-head">
                <span className="eyebrow">
                  Node {inspectedNode.id} · {inspectedNode.district}
                </span>
                <strong className="tabular-nums">{inspectedNode.surfaceTempC.toFixed(1)}°C</strong>
              </div>
              <p className="heatsink-inspector-class">
                {inspectedNode.label} · Partition{" "}
                {inspectedNode.partition === "S" ? "S (Heat-Burdened)" : "S̄ (Cooling Sink)"}
              </p>
              <div className="suite-tool-kv-list">
                <div className="suite-tool-kv-row">
                  <span>Fiedler coordinate v₂(i)</span>
                  <strong className="tabular-nums">{inspectedNode.fiedlerV2.toFixed(4)}</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Weighted degree dᵢ</span>
                  <strong className="tabular-nums">{inspectedNode.degree.toFixed(2)}</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Tree canopy cover</span>
                  <strong className="tabular-nums">{inspectedNode.canopyPct}%</strong>
                </div>
                <div className="suite-tool-kv-row">
                  <span>Cut boundary status</span>
                  <strong>
                    {inspectedNode.isCutBoundaryNode ? "On bottleneck seam ∂S" : "Interior node"}
                  </strong>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Fiedler Sweep Ordering Strip */}
      <div className="cheeger-sweep-strip" aria-label="Fiedler eigenvector sorted partition strip">
        <div className="cheeger-sweep-strip-head">
          <strong>Fiedler Sweep Ordering (click any node boundary to test partition cut k)</strong>
          <span className="tabular-nums">
            Cut after rank #{analysis.activeCutIndex} ({sortedNodes[analysis.activeCutIndex - 1]?.id})
          </span>
        </div>
        <div className="cheeger-sweep-nodes">
          {sortedNodes.map((node, idx) => {
            const rank = idx + 1;
            const isCutAfter = rank === analysis.activeCutIndex;
            const isOptimalCut = rank === analysis.optimalCutIndex;
            return (
              <div key={node.id} className="cheeger-sweep-item-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNodeId(node.id);
                    if (rank < sortedNodes.length) {
                      setManualCutIndex(rank === analysis.optimalCutIndex ? null : rank);
                    }
                  }}
                  className={`cheeger-sweep-chip ${node.partition === "S" ? "is-hot-side" : "is-cool-side"} ${
                    node.isCutBoundaryNode ? "is-boundary" : ""
                  }`}
                  title={`${node.label}: v₂=${node.fiedlerV2.toFixed(3)}, click to cut after rank ${rank}`}
                >
                  <span className="tabular-nums">{node.id}</span>
                  <small className="tabular-nums">{node.fiedlerV2.toFixed(2)}</small>
                </button>
                {isCutAfter ? (
                  <span
                    className={`cheeger-cut-divider ${isOptimalCut ? "is-optimal" : ""}`}
                    title="Active Cheeger partition cut"
                  >
                    {isOptimalCut ? "h*" : "cut"}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="spectral-footer-note">
        <Sigma width={18} height={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>Live Cheeger Inequality Engine:</strong>{" "}
          Conductance <code>φ(S) = |∂S| / min(vol(S), vol(S̄))</code> is evaluated across every prefix of the normalized Laplacian Fiedler vector <code>v₂</code>. Adding a cooling bridge across the seam raises <code>λ₂</code> and relieves the thermal bottleneck <code>h(G)</code>.
        </div>
      </div>
    </section>
  );
}

export default CheegerSpectralWorkbench;
