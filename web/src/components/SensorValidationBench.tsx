import { useMemo, useState } from "react";
import * as d3 from "d3";

import {
  computeOlsValidation,
  parseSensorCsv,
  type ValidationStationInput,
} from "../lib/solution-suite-engine";
import "./lab-enhancements.css";

const BOSTON_TRANSECT_STATIONS: ValidationStationInput[] = [
  {
    id: "BOS-01",
    name: "East Boston Urban Canopy Station",
    stationType: "EPA Urban Monitor",
    observedTempC: 34.2,
    modeledSpectralStress: 0.88,
    coolingAccessScore: 24,
  },
  {
    id: "BOS-02",
    name: "Roxbury Community Garden Node",
    stationType: "Citizen Ambient",
    observedTempC: 35.8,
    modeledSpectralStress: 0.94,
    coolingAccessScore: 16,
  },
  {
    id: "BOS-03",
    name: "Boston Common Core Sensor",
    stationType: "NOAA Surface",
    observedTempC: 28.4,
    modeledSpectralStress: 0.22,
    coolingAccessScore: 88,
  },
  {
    id: "BOS-04",
    name: "Dorchester Transit Corridor",
    stationType: "EPA Urban Monitor",
    observedTempC: 33.9,
    modeledSpectralStress: 0.81,
    coolingAccessScore: 31,
  },
  {
    id: "BOS-05",
    name: "Back Bay Esplanade Breeze Station",
    stationType: "NOAA Surface",
    observedTempC: 29.1,
    modeledSpectralStress: 0.29,
    coolingAccessScore: 82,
  },
  {
    id: "BOS-06",
    name: "Mattapan Blue Hill Ave Transect",
    stationType: "Mobile Trajectory",
    observedTempC: 36.4,
    modeledSpectralStress: 0.96,
    coolingAccessScore: 12,
  },
];

const SAMPLE_IMPORT_CSV = `name,observed_temp_c,modeled_stress,cooling_access
Nubian Sq Bus Platform,35.6,0.91,19
Jamaica Pond Path,27.8,0.18,92
Chelsea Creek Overpass,34.7,0.85,22
Arnold Arboretum Edge,28.9,0.26,86
Maverick Sq Plaza,34.9,0.87,25`;

export default function SensorValidationBench() {
  const [stations, setStations] = useState<ValidationStationInput[]>(BOSTON_TRANSECT_STATIONS);
  const [noiseLevel, setNoiseLevel] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string>("BOS-02");
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [csvDraft, setCsvDraft] = useState(SAMPLE_IMPORT_CSV);
  const [csvError, setCsvError] = useState<string | null>(null);

  const perturbedInput = useMemo(
    () =>
      stations.map((station, index) => {
        const deterministicOffset = (index % 2 === 0 ? 1 : -1) * noiseLevel * 0.28;
        return {
          ...station,
          observedTempC: Number((station.observedTempC + deterministicOffset).toFixed(1)),
        };
      }),
    [stations, noiseLevel],
  );

  const validation = useMemo(() => computeOlsValidation(perturbedInput), [perturbedInput]);
  const selectedStation =
    validation.stations.find((s) => s.id === selectedId) ?? validation.stations[0] ?? null;

  const chart = useMemo(() => {
    const pts = validation.stations;
    const width = 460;
    const height = 250;
    const margin = { top: 20, right: 20, bottom: 38, left: 48 };
    const xMin = Math.floor(Math.min(...pts.map((p) => p.observedTempC), 26) - 1);
    const xMax = Math.ceil(Math.max(...pts.map((p) => p.observedTempC), 37) + 1);
    const x = d3.scaleLinear().domain([xMin, xMax]).range([margin.left, width - margin.right]);
    const y = d3.scaleLinear().domain([0, 1.05]).range([height - margin.bottom, margin.top]);

    const yStart = validation.slope * xMin + validation.intercept;
    const yEnd = validation.slope * xMax + validation.intercept;

    return {
      width,
      height,
      margin,
      x,
      y,
      xTicks: x.ticks(5),
      yTicks: [0, 0.25, 0.5, 0.75, 1.0],
      lineX1: x(xMin),
      lineY1: y(Math.max(0, Math.min(1.05, yStart))),
      lineX2: x(xMax),
      lineY2: y(Math.max(0, Math.min(1.05, yEnd))),
    };
  }, [validation]);

  const handleImportCsv = () => {
    const parsed = parseSensorCsv(csvDraft);
    if (parsed.length < 3) {
      setCsvError("Provide at least 3 valid CSV rows (station name, temp C, modeled stress 0..1).");
      return;
    }
    setCsvError(null);
    setStations(parsed);
    setSelectedId(parsed[0].id);
    setShowCsvImport(false);
  };

  return (
    <section id="sensor-validation-bench" className="suite-tool-card" aria-label="Ground truth sensor validation bench">
      <div className="suite-tool-head">
        <div>
          <span className="eyebrow">Step 02 · Empirical Ground-Truth Calibration</span>
          <h3>In-Situ Sensor OLS Regression &amp; Residual Diagnostics</h3>
          <p className="suite-tool-subtitle">
            Fit exact ordinary least-squares regression between observed field air-temperature transects and modeled spectral heat stress, inspect station residuals, or import your own CSV sensor sweep.
          </p>
        </div>
        <div className="suite-tool-actions">
          <button
            type="button"
            className="suite-tool-option-btn"
            onClick={() => setShowCsvImport((v) => !v)}
          >
            {showCsvImport ? "Close CSV importer" : "Import CSV transect"}
          </button>
          <button
            type="button"
            className="suite-tool-option-btn"
            onClick={() => {
              setStations(BOSTON_TRANSECT_STATIONS);
              setNoiseLevel(0);
              setSelectedId("BOS-02");
              setCsvError(null);
            }}
          >
            Reset Boston stations
          </button>
        </div>
      </div>

      {showCsvImport ? (
        <div className="suite-tool-surface">
          <label className="suite-tool-field">
            <span>Paste sensor transect CSV (name, observed_temp_c, modeled_stress_0_to_1, cooling_access_pct)</span>
            <textarea
              rows={5}
              value={csvDraft}
              onChange={(e) => setCsvDraft(e.target.value)}
              className="suite-csv-textarea"
            />
          </label>
          {csvError ? <p className="suite-error-text" role="alert">{csvError}</p> : null}
          <div className="suite-tool-actions">
            <button type="button" className="button-link" onClick={handleImportCsv}>
              Run regression on CSV rows
            </button>
          </div>
        </div>
      ) : null}

      <div className="suite-tool-stats">
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Coefficient (R²)</span>
          <span className="suite-tool-stat-value tabular-nums">{validation.rSquared.toFixed(3)}</span>
          <span className="suite-tool-stat-note tabular-nums">r = {validation.pearsonR.toFixed(3)} · p {validation.pValueLabel}</span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Residual RMSE</span>
          <span className="suite-tool-stat-value tabular-nums">±{validation.rmseStress.toFixed(3)}</span>
          <span className="suite-tool-stat-note tabular-nums">≈ ±{validation.rmseTempEquivalentC.toFixed(2)} °C equiv.</span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">OLS Slope (dStress / °C)</span>
          <span className="suite-tool-stat-value tabular-nums">{validation.slope.toFixed(4)}</span>
          <span className="suite-tool-stat-note tabular-nums">t-stat = {validation.tStat.toFixed(2)} (n = {validation.n})</span>
        </div>
        <div className="suite-tool-stat">
          <span className="suite-tool-stat-label">Evidence Gate</span>
          <span className="suite-tool-stat-note" style={{ fontSize: 13.5, marginTop: 4 }}>{validation.readinessLabel}</span>
        </div>
      </div>

      <div className="spectral-controls-bar">
        <label htmlFor="sensor-noise-slider" className="spectral-slider-label">
          <strong>
            Microclimate Sensor Drift Perturbation: <code className="tabular-nums">±{(noiseLevel * 0.28).toFixed(2)}°C</code>
          </strong>
          <small>Test how sensitive the regression fit and readiness classification remain under sensor calibration drift.</small>
        </label>
        <input
          id="sensor-noise-slider"
          type="range"
          min="0"
          max="6"
          step="0.5"
          value={noiseLevel}
          onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
          className="spectral-slider-input"
        />
      </div>

      <div className="suite-tool-split">
        <div className="suite-d3-chart-box">
          <div className="suite-d3-caption">
            <span>Observed Temperature (°C) vs. Modeled Spectral Stress</span>
            <span>Click any station point</span>
          </div>
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="suite-d3-svg"
            role="img"
            aria-label="OLS regression scatter plot of observed temperature versus modeled spectral stress"
          >
            {chart.yTicks.map((tick) => (
              <g key={tick}>
                <line
                  x1={chart.margin.left}
                  x2={chart.width - chart.margin.right}
                  y1={chart.y(tick)}
                  y2={chart.y(tick)}
                  stroke="rgba(16,32,51,0.08)"
                />
                <text x={chart.margin.left - 8} y={chart.y(tick) + 4} textAnchor="end" className="suite-svg-label">
                  {tick.toFixed(2)}
                </text>
              </g>
            ))}
            {chart.xTicks.map((tick) => (
              <g key={tick}>
                <line
                  x1={chart.x(tick)}
                  x2={chart.x(tick)}
                  y1={chart.height - chart.margin.bottom}
                  y2={chart.height - chart.margin.bottom + 5}
                  stroke="rgba(16,32,51,0.2)"
                />
                <text x={chart.x(tick)} y={chart.height - 14} textAnchor="middle" className="suite-svg-label">
                  {tick}°C
                </text>
              </g>
            ))}

            <line
              x1={chart.lineX1}
              y1={chart.lineY1}
              x2={chart.lineX2}
              y2={chart.lineY2}
              stroke="#0b625b"
              strokeWidth="2"
              strokeDasharray="5 3"
            />

            {validation.stations.map((st) => {
              const cx = chart.x(st.observedTempC);
              const cy = chart.y(st.modeledSpectralStress);
              const cyPred = chart.y(Math.max(0, Math.min(1.05, st.predictedStress)));
              const isSelected = selectedStation?.id === st.id;
              return (
                <g key={st.id} style={{ cursor: "pointer" }} onClick={() => setSelectedId(st.id)}>
                  <line x1={cx} x2={cx} y1={cy} y2={cyPred} stroke="#b45309" strokeWidth="1.25" opacity="0.6" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 7.5 : 5.5}
                    fill={isSelected ? "#b45309" : "#075985"}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              );
            })}
          </svg>
          {selectedStation ? (
            <div className="suite-point-readout tabular-nums">
              <strong>{selectedStation.name}</strong>
              <span>
                Obs {selectedStation.observedTempC.toFixed(1)}°C · Modeled {selectedStation.modeledSpectralStress.toFixed(2)} · OLS Residual {selectedStation.residual >= 0 ? "+" : ""}{selectedStation.residual.toFixed(3)}
              </span>
            </div>
          ) : null}
        </div>

        <div className="suite-tool-table-wrap">
          <table className="suite-tool-table tabular-nums">
            <thead>
              <tr>
                <th>Station</th>
                <th>Obs (°C)</th>
                <th>Stress</th>
                <th>Residual</th>
              </tr>
            </thead>
            <tbody>
              {validation.stations.map((st) => (
                <tr
                  key={st.id}
                  className={selectedStation?.id === st.id ? "is-selected-row" : ""}
                  onClick={() => setSelectedId(st.id)}
                  style={{ cursor: "pointer" }}
                >
                  <td>
                    <strong>{st.name}</strong>
                    <div className="suite-tool-option-meta">{st.id} · {st.stationType}</div>
                  </td>
                  <td>{st.observedTempC.toFixed(1)}°C</td>
                  <td>{st.modeledSpectralStress.toFixed(2)}</td>
                  <td>{st.residual >= 0 ? "+" : ""}{st.residual.toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="suite-tool-callout">
        <span>
          <strong>Method boundary:</strong> Ordinary least squares tests monotonic alignment between ground air temperature and derived spectral stress; residuals highlight microclimate factors (sea breeze, hyperlocal shade) omitted by 70m satellite cells.
        </span>
      </div>
    </section>
  );
}
