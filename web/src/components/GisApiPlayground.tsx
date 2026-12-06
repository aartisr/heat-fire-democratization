import { useState } from "react";
import "./lab-enhancements.css";

type EndpointKey = "heatsink" | "map" | "scenario" | "spectral" | "trust";

const ENDPOINT_OPTIONS: Array<{
  id: EndpointKey;
  label: string;
  description: string;
  buildPath: (cityId: string, budgetUsd: number) => string;
}> = [
  {
    id: "heatsink",
    label: "Heat-Sink GeoJSON",
    description: "117-cell passive cooling potential, Fiedler leverage, and Cheeger seam zones.",
    buildPath: (cityId) => `/api/v1/heat-sink-analysis?cityId=${encodeURIComponent(cityId)}`,
  },
  {
    id: "map",
    label: "City Map & Overlays",
    description: "Boundary GeoJSON, Landsat/ECOSTRESS layers, and cooling-access overlays.",
    buildPath: (cityId) => `/api/v1/cities/${encodeURIComponent(cityId)}/map`,
  },
  {
    id: "scenario",
    label: "Scenario Allocation",
    description: "Stateless evidence-first unit-cost allocation for a requested budget.",
    buildPath: (cityId, budgetUsd) =>
      `/api/v1/scenarios/preview?city_id=${encodeURIComponent(cityId)}&budget_usd=${budgetUsd}&planning_mode=evidence_first`,
  },
  {
    id: "spectral",
    label: "Spectral Summary",
    description: "Cheeger feature counts, cooling zone highlights, and artifact paths.",
    buildPath: (cityId) => `/api/v1/cities/${encodeURIComponent(cityId)}/spectral`,
  },
  {
    id: "trust",
    label: "SHA-256 Trust Audit",
    description: "Reproducibility manifest hashes, byte sizes, and provenance status.",
    buildPath: (cityId) => `/api/v1/cities/${encodeURIComponent(cityId)}/trust-audit`,
  },
];

export default function GisApiPlayground() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<EndpointKey>("heatsink");
  const [cityId, setCityId] = useState("boston");
  const [budgetUsd, setBudgetUsd] = useState(1_000_000);
  const [copiedTarget, setCopiedTarget] = useState<"url" | "python" | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [liveResponse, setLiveResponse] = useState<{
    status: number;
    latencyMs: number;
    sizeKiB: string;
    payload: unknown;
  } | null>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3000";
  const currentOption = ENDPOINT_OPTIONS.find((e) => e.id === selectedEndpoint) ?? ENDPOINT_OPTIONS[0];
  const relativePath = currentOption.buildPath(cityId, budgetUsd);
  const fullUrl = `${origin}${relativePath}`;

  const executeLiveQuery = async () => {
    setIsExecuting(true);
    setErrorMsg(null);
    const t0 = performance.now();
    try {
      const res = await fetch(relativePath, { headers: { Accept: "application/json" } });
      const text = await res.text();
      const elapsed = Math.round(performance.now() - t0);
      const parsed = JSON.parse(text) as unknown;
      setLiveResponse({
        status: res.status,
        latencyMs: elapsed,
        sizeKiB: (new Blob([text]).size / 1024).toFixed(1),
        payload: parsed,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to query live API endpoint.");
    } finally {
      setIsExecuting(false);
    }
  };

  const copyToClipboard = async (text: string, target: "url" | "python") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      setTimeout(() => setCopiedTarget(null), 2000);
    } catch {
      // Clipboard may be blocked in restricted frames.
    }
  };

  const downloadResponse = () => {
    if (!liveResponse) return;
    const json = JSON.stringify(liveResponse.payload, null, 2);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${cityId}_${selectedEndpoint}.geojson`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const pythonSnippet = `import requests

url = "${fullUrl}"
resp = requests.get(url, timeout=15)
resp.raise_for_status()
data = resp.json()
print("Top keys:", list(data.keys()))`;

  const previewJson = liveResponse
    ? JSON.stringify(liveResponse.payload, null, 2).slice(0, 8000)
    : 'Click "Execute Live Query" to fetch real JSON/GeoJSON from the running Express backend.';

  return (
    <section className="suite-tool-card" aria-label="Live Open GIS API explorer">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 06 · Live Open GIS &amp; Provenance API</span>
          <h3>Live Endpoint Inspector &amp; GeoJSON Downloader</h3>
          <p className="suite-tool-subtitle">
            Execute real HTTP requests against this server’s active <code>/api/v1/*</code> GeoJSON, spectral, scenario-allocation, and SHA-256 trust-audit routes—no mocked stubs.
          </p>
        </div>
        {liveResponse ? (
          <span className="suite-status-tag tabular-nums">
            HTTP {liveResponse.status} · {liveResponse.latencyMs} ms · {liveResponse.sizeKiB} KiB
          </span>
        ) : null}
      </div>

      <div className="suite-tool-picker" role="tablist" aria-label="Live backend endpoints">
        {ENDPOINT_OPTIONS.map((option) => (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={selectedEndpoint === option.id}
            onClick={() => setSelectedEndpoint(option.id)}
            className={`suite-tool-option ${selectedEndpoint === option.id ? "is-active" : ""}`}
          >
            <span className="suite-tool-option-title">{option.label}</span>
            <span className="suite-tool-option-meta">{option.description}</span>
          </button>
        ))}
      </div>

      <div className="suite-tool-controls">
        <label className="suite-tool-field">
          <span>Study City ID</span>
          <select value={cityId} onChange={(e) => setCityId(e.target.value)}>
            <option value="boston">boston (Bundled Flagship GeoJSON)</option>
            <option value="new-york-city">new-york-city</option>
            <option value="chicago">chicago</option>
          </select>
        </label>
        <label className="suite-tool-field">
          <span>Scenario Budget (USD)</span>
          <input
            type="number"
            min={50000}
            step={50000}
            value={budgetUsd}
            onChange={(e) => setBudgetUsd(Math.max(50000, Number(e.target.value) || 50000))}
          />
        </label>
      </div>

      <div className="suite-tool-codepanel">
        <div className="suite-tool-codehead">
          <span>GET · Live Server Endpoint</span>
          <button type="button" onClick={() => void copyToClipboard(fullUrl, "url")} className="suite-tool-ghostbtn">
            {copiedTarget === "url" ? "Copied URL" : "Copy URL"}
          </button>
        </div>
        <pre className="suite-tool-codepre">{fullUrl}</pre>
        <div className="suite-tool-codefoot">
          <button type="button" onClick={() => void executeLiveQuery()} disabled={isExecuting} className="button-link">
            {isExecuting ? "Fetching Live Endpoint…" : "Execute Live Query"}
          </button>
          {liveResponse ? (
            <button type="button" onClick={downloadResponse} className="suite-tool-ghostbtn">
              Download Response JSON ({liveResponse.sizeKiB} KiB)
            </button>
          ) : null}
        </div>
      </div>

      {errorMsg ? <p className="suite-error-text" role="alert">{errorMsg}</p> : null}

      <div className="suite-tool-split">
        <div className="suite-tool-codepanel">
          <div className="suite-tool-codehead">
            <span>Live Server Payload Preview</span>
            <span className="tabular-nums">{liveResponse ? `${liveResponse.sizeKiB} KiB` : "Ready"}</span>
          </div>
          <pre className="suite-tool-codepre">{previewJson}</pre>
        </div>

        <div className="suite-tool-codepanel">
          <div className="suite-tool-codehead">
            <span>Working Python Client Snippet</span>
            <button type="button" onClick={() => void copyToClipboard(pythonSnippet, "python")} className="suite-tool-ghostbtn">
              {copiedTarget === "python" ? "Copied Python" : "Copy Python"}
            </button>
          </div>
          <pre className="suite-tool-codepre">{pythonSnippet}</pre>
        </div>
      </div>
    </section>
  );
}
