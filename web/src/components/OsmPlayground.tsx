import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import * as d3 from "d3";

import { getHeatSinkAnalysis } from "../lib/api";
import { computeOverpassLaplacianPreview } from "../lib/solution-suite-engine";
import "./lab-enhancements.css";

interface CityPreset {
  id: string;
  name: string;
  country: string;
  adminLevel: number;
  osmRelation: number;
  nodesCount: number;
  edgesCount: number;
  avgConductance: number;
  sampleBbox: [number, number, number, number];
  sourceNote: string;
}

const PRESET_CITIES: CityPreset[] = [
  {
    id: "boston",
    name: "Boston, MA",
    country: "USA · Live Bundled Study",
    adminLevel: 8,
    osmRelation: 2315704,
    nodesCount: 117,
    edgesCount: 286,
    avgConductance: 0.248,
    sampleBbox: [42.2279, -71.1912, 42.3969, -70.986],
    sourceNote: "Live Boston study graph & heat-sink metrics",
  },
  {
    id: "nyc",
    name: "New York City (5 Boroughs)",
    country: "USA",
    adminLevel: 8,
    osmRelation: 175905,
    nodesCount: 4210,
    edgesCount: 8940,
    avgConductance: 0.142,
    sampleBbox: [40.4774, -74.2591, 40.9176, -73.7004],
    sourceNote: "Illustrative municipal street topology benchmark",
  },
  {
    id: "chicago",
    name: "Chicago",
    country: "USA",
    adminLevel: 8,
    osmRelation: 122604,
    nodesCount: 3180,
    edgesCount: 6520,
    avgConductance: 0.189,
    sampleBbox: [41.6443, -87.9402, 42.0231, -87.524],
    sourceNote: "Illustrative municipal street topology benchmark",
  },
  {
    id: "london",
    name: "Greater London",
    country: "United Kingdom",
    adminLevel: 6,
    osmRelation: 65606,
    nodesCount: 5120,
    edgesCount: 11400,
    avgConductance: 0.118,
    sampleBbox: [51.2868, -0.5103, 51.6919, 0.334],
    sourceNote: "Illustrative municipal street topology benchmark",
  },
  {
    id: "tokyo",
    name: "Tokyo (23 Special Wards)",
    country: "Japan",
    adminLevel: 7,
    osmRelation: 1543125,
    nodesCount: 6450,
    edgesCount: 14200,
    avgConductance: 0.098,
    sampleBbox: [35.5385, 139.5601, 35.8986, 139.9189],
    sourceNote: "Illustrative municipal street topology benchmark",
  },
  {
    id: "paris",
    name: "Paris Intra-Muros",
    country: "France",
    adminLevel: 8,
    osmRelation: 7444,
    nodesCount: 2890,
    edgesCount: 5930,
    avgConductance: 0.215,
    sampleBbox: [48.8155, 2.2241, 48.9021, 2.4699],
    sourceNote: "Illustrative municipal street topology benchmark",
  },
];

export default function OsmPlayground() {
  const [selectedCity, setSelectedCity] = useState<CityPreset>(PRESET_CITIES[0]);
  const [customCityName, setCustomCityName] = useState(PRESET_CITIES[0].name);
  const [customBbox, setCustomBbox] = useState(PRESET_CITIES[0].sampleBbox.join(","));
  const [queryMode, setQueryMode] = useState<"overpass" | "osmnx">("overpass");
  const [copied, setCopied] = useState(false);

  const studyQuery = useQuery({
    queryKey: ["suite-osm-heatsink", selectedCity.id],
    queryFn: () => getHeatSinkAnalysis({ cityId: selectedCity.id }),
    staleTime: 5 * 60 * 1000,
  });

  const liveStats = useMemo(() => {
    const hasStudyData = Boolean(studyQuery.data?.available);
    const conductance = hasStudyData
      ? studyQuery.data?.summary.meanConductance ?? selectedCity.avgConductance
      : selectedCity.avgConductance;
    const vertices = hasStudyData
      ? studyQuery.data?.summary.totalCells ?? selectedCity.nodesCount
      : selectedCity.nodesCount;
    const edges = selectedCity.edgesCount;
    const computed = computeOverpassLaplacianPreview(conductance, vertices);
    const lambda2 = hasStudyData ? studyQuery.data?.summary.baselineLambda2 ?? computed.lambda2 : computed.lambda2;
    return {
      cityName: customCityName.trim() || selectedCity.name,
      vertices,
      edges,
      conductance,
      lambda2,
      cheegerLower: Number((lambda2 / 2).toFixed(4)),
      cheegerUpper: Number(Math.sqrt(2 * lambda2).toFixed(4)),
      spectrum: computed.spectrum,
      isLiveStudy: hasStudyData,
    };
  }, [selectedCity, customCityName, studyQuery.data]);

  const queryText = useMemo(() => {
    const cityToken = (customCityName.trim() || selectedCity.name).split(",")[0].split("(")[0].trim();
    if (queryMode === "osmnx") {
      return `import osmnx as ox
import networkx as nx
import numpy as np

# Extract walkable & cooling-corridor street network
G = ox.graph_from_place("${customCityName.trim() || selectedCity.name}", network_type="walk")
L = nx.normalized_laplacian_matrix(nx.Graph(G)).astype(float)
eigvals = np.linalg.eigvalsh(L.toarray())[:8]
print("Fiedler spectral gap lambda_2:", round(float(eigvals[1]), 4))`;
    }
    return `[out:json][timeout:25];
(
  relation["boundary"="administrative"]["admin_level"="${selectedCity.adminLevel}"]["name"~"${cityToken}", i];
  way(r)["highway"~"primary|secondary|tertiary|residential|footway|path"];
  node(w);
);
out body;
>;
out skel qt;
// BBOX filter: ${customBbox}`;
  }, [selectedCity, customCityName, customBbox, queryMode]);

  const { xScale, yScale, barData } = useMemo(() => {
    const x = d3
      .scaleBand<number>()
      .domain(liveStats.spectrum.map((_, i) => i + 1))
      .range([42, 340])
      .padding(0.24);
    const maxEig = Math.max(0.4, ...liveStats.spectrum);
    const y = d3.scaleLinear().domain([0, maxEig * 1.1]).range([132, 18]);
    return {
      xScale: x,
      yScale: y,
      barData: liveStats.spectrum.map((val, idx) => ({ idx: idx + 1, val })),
    };
  }, [liveStats.spectrum]);

  const copyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted frames.
    }
  };

  return (
    <section id="osm-playground" className="suite-tool-card" aria-label="OpenStreetMap boundary and street graph pipeline">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 01 · Municipal Network Ingestion &amp; Spectrum</span>
          <h3>OpenStreetMap Boundary &amp; Normalized Laplacian Synthesis</h3>
          <p className="suite-tool-subtitle">
            Generate Overpass QL or Python OSMnx extraction queries, customize municipal bounding coordinates, and inspect the resulting Laplacian eigenvalue gap (λ₂) and Cheeger bottleneck bounds.
          </p>
        </div>
        <span className="suite-status-tag">
          {liveStats.isLiveStudy ? "Registered city API baseline" : "Benchmark topology model"}
        </span>
      </div>

      <div className="suite-tool-picker" role="group" aria-label="Preset municipalities">
        {PRESET_CITIES.map((city) => {
          const isActive = selectedCity.id === city.id;
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => {
                setSelectedCity(city);
                setCustomCityName(city.name);
                setCustomBbox(city.sampleBbox.join(","));
              }}
              aria-pressed={isActive}
              className={`suite-tool-option ${isActive ? "is-active" : ""}`}
            >
              <span className="suite-tool-option-title">{city.name.split("(")[0].trim()}</span>
              <span className="suite-tool-option-meta">{city.country}</span>
            </button>
          );
        })}
      </div>

      <div className="suite-tool-controls">
        <label className="suite-tool-field">
          <span>Target Municipality Label</span>
          <input
            type="text"
            value={customCityName}
            onChange={(e) => setCustomCityName(e.target.value)}
          />
        </label>
        <label className="suite-tool-field">
          <span>Bounding Box (minLat, minLon, maxLat, maxLon)</span>
          <input
            type="text"
            value={customBbox}
            onChange={(e) => setCustomBbox(e.target.value)}
          />
        </label>
        <div className="suite-tool-field">
          <span>Extraction Target</span>
          <div className="spectral-mode-switch" role="group" aria-label="Query script format">
            <button
              type="button"
              className={`spectral-mode-btn ${queryMode === "overpass" ? "is-active" : ""}`}
              onClick={() => setQueryMode("overpass")}
            >
              Overpass QL
            </button>
            <button
              type="button"
              className={`spectral-mode-btn ${queryMode === "osmnx" ? "is-active" : ""}`}
              onClick={() => setQueryMode("osmnx")}
            >
              Python OSMnx
            </button>
          </div>
        </div>
      </div>

      <div className="suite-tool-split">
        <div className="suite-tool-codepanel">
          <div className="suite-tool-codehead">
            <span>{queryMode === "overpass" ? "Overpass QL Boundary & Street Query" : "Python OSMnx + SciPy Pipeline"}</span>
            <button
              type="button"
              onClick={() => void copyCode(queryText)}
              className="suite-tool-ghostbtn"
            >
              {copied ? "Copied" : "Copy query"}
            </button>
          </div>
          <pre className="suite-tool-codepre">{queryText}</pre>
          <div className="suite-tool-codefoot">
            <span>OSM Relation #{selectedCity.osmRelation} · Admin level {selectedCity.adminLevel}</span>
            <span>{selectedCity.sourceNote}</span>
          </div>
        </div>

        <div className="suite-tool-surface">
          <div className="spectral-panel-head">
            <span className="eyebrow">Spectral Topology Readout</span>
            <strong className="spectral-panel-tag tabular-nums">λ₂ = {liveStats.lambda2.toFixed(4)}</strong>
          </div>

          <div className="suite-tool-stats">
            <div className="suite-tool-stat">
              <span className="suite-tool-stat-label">Graph Nodes / Cells</span>
              <span className="suite-tool-stat-value tabular-nums">{liveStats.vertices.toLocaleString()}</span>
              <span className="suite-tool-stat-note">{liveStats.edges.toLocaleString()} adjacency links</span>
            </div>
            <div className="suite-tool-stat">
              <span className="suite-tool-stat-label">Cheeger Conductance (φ)</span>
              <span className="suite-tool-stat-value tabular-nums">{liveStats.conductance.toFixed(3)}</span>
              <span className="suite-tool-stat-note tabular-nums">
                Bound [{liveStats.cheegerLower}, {liveStats.cheegerUpper}]
              </span>
            </div>
          </div>

          <div className="suite-d3-chart-box">
            <div className="suite-d3-caption">
              <span>Low-frequency Laplacian spectrum (λ₁ – λ₈)</span>
              <span className="tabular-nums">λ₂/2 ≤ φ ≤ √(2λ₂)</span>
            </div>
            <svg viewBox="0 0 360 156" className="suite-d3-svg" role="img" aria-label="Normalized Laplacian eigenvalue spectrum chart">
              <line x1="42" x2="340" y1="132" y2="132" stroke="rgba(16,32,51,0.16)" />
              {barData.map((bar) => {
                const bx = xScale(bar.idx) ?? 0;
                const bw = xScale.bandwidth();
                const by = yScale(bar.val);
                const bh = Math.max(2, 132 - by);
                const isFiedler = bar.idx === 2;
                return (
                  <g key={bar.idx}>
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx="3"
                      fill={isFiedler ? "#b45309" : "#0b625b"}
                      opacity={bar.idx === 1 ? 0.28 : 0.9}
                    />
                    <text x={bx + bw / 2} y="146" textAnchor="middle" className="suite-svg-label">
                      λ{bar.idx}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>
    </section>
  );
}
