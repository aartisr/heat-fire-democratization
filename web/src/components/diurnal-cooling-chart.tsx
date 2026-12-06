import { useMemo, useState } from "react";
import * as d3 from "d3";

import { celsiusToFahrenheit, type DiurnalHourPoint, type DiurnalSimulationResult } from "../lib/address-advice";

type DiurnalCoolingChartProps = {
  simulation: DiurnalSimulationResult;
  checkedCount: number;
};

const WIDTH = 740;
const HEIGHT = 264;
const MARGIN = { top: 20, right: 20, bottom: 34, left: 48 };

function formatTemp(c: number, useFahrenheit: boolean): string {
  return useFahrenheit ? `${celsiusToFahrenheit(c).toFixed(0)}°F` : `${c.toFixed(1)}°C`;
}

export function DiurnalCoolingChart({ simulation, checkedCount }: DiurnalCoolingChartProps) {
  const [useFahrenheit, setUseFahrenheit] = useState(true);
  const [activeHour, setActiveHour] = useState<number>(16);

  const { xScale, yScale, outdoorPath, unmitigatedPath, plannedPath, reliefAreaPath, windowBands, activePoint } = useMemo(() => {
    const pts = simulation.points;
    const x = d3.scaleLinear().domain([5, 24]).range([MARGIN.left, WIDTH - MARGIN.right]);

    const allVals = pts.flatMap((p) => [p.outdoorC, p.unmitigatedIndoorC, p.plannedIndoorC]);
    const minVal = Math.floor(Math.min(...allVals) - 1.5);
    const maxVal = Math.ceil(Math.max(...allVals) + 1.5);
    const y = d3.scaleLinear().domain([minVal, maxVal]).range([HEIGHT - MARGIN.bottom, MARGIN.top]);

    const lineGen = (getter: (d: DiurnalHourPoint) => number) =>
      d3
        .line<DiurnalHourPoint>()
        .x((d) => x(d.hour))
        .y((d) => y(getter(d)))
        .curve(d3.curveMonotoneX)(pts) ?? "";

    const areaGen =
      d3
        .area<DiurnalHourPoint>()
        .x((d) => x(d.hour))
        .y0((d) => y(d.unmitigatedIndoorC))
        .y1((d) => y(d.plannedIndoorC))
        .curve(d3.curveMonotoneX)(pts) ?? "";

    // Group contiguous operating window bands (flush or peak_care)
    const bands: Array<{ start: number; end: number; kind: "flush" | "peak_care"; label: string }> = [];
    for (const pt of pts) {
      if (pt.windowKind === "seal") continue;
      const last = bands[bands.length - 1];
      if (last && last.kind === pt.windowKind && last.end === pt.hour) {
        last.end = Math.min(24, pt.hour + 1);
      } else {
        bands.push({
          start: pt.hour,
          end: Math.min(24, pt.hour + 1),
          kind: pt.windowKind,
          label: pt.windowKind === "flush" ? "Cool-air flush" : "Peak heat stress",
        });
      }
    }

    const chosen = pts.find((p) => p.hour === activeHour) ?? pts[Math.min(pts.length - 1, 11)];

    return {
      xScale: x,
      yScale: y,
      outdoorPath: lineGen((d) => d.outdoorC),
      unmitigatedPath: lineGen((d) => d.unmitigatedIndoorC),
      plannedPath: lineGen((d) => d.plannedIndoorC),
      reliefAreaPath: areaGen,
      windowBands: bands,
      activePoint: chosen,
    };
  }, [simulation, activeHour]);

  const yTicks = yScale.ticks(5);
  const xTicks = [5, 8, 12, 16, 20, 24];

  const handleSvgPointer = (clientX: number, svgEl: SVGSVGElement) => {
    const rect = svgEl.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((clientX - rect.left) / rect.width) * WIDTH;
    const clampedX = Math.max(MARGIN.left, Math.min(WIDTH - MARGIN.right, svgX));
    const hourEstimate = Math.round(xScale.invert(clampedX));
    setActiveHour(Math.max(5, Math.min(24, hourEstimate)));
  };

  return (
    <div className="cp-diurnal-shell">
      <div className="cp-diurnal-header">
        <div>
          <p className="eyebrow">24-hour thermal flywheel simulator · illustrative physics</p>
          <h3>When to seal out heat vs. flush cool night air</h3>
        </div>
        <div className="cp-unit-toggle" role="group" aria-label="Temperature display unit">
          <button
            type="button"
            className={useFahrenheit ? "is-active" : ""}
            onClick={() => setUseFahrenheit(true)}
          >
            °F
          </button>
          <button
            type="button"
            className={!useFahrenheit ? "is-active" : ""}
            onClick={() => setUseFahrenheit(false)}
          >
            °C
          </button>
        </div>
      </div>

      <div className="cp-diurnal-kpis">
        <div>
          <span>Peak outdoor</span>
          <strong>{formatTemp(simulation.peakOutdoorC, useFahrenheit)}</strong>
        </div>
        <div>
          <span>Unshaded indoor est.</span>
          <strong>{formatTemp(simulation.peakUnmitigatedIndoorC, useFahrenheit)}</strong>
        </div>
        <div>
          <span>With {checkedCount} checked action{checkedCount === 1 ? "" : "s"}</span>
          <strong className="cp-kpi-relief">
            {formatTemp(simulation.peakPlannedIndoorC, useFahrenheit)}
            {simulation.estimatedIndoorPeakReliefC > 0 ? (
              <em>
                {" "}
                (−{useFahrenheit ? `${((simulation.estimatedIndoorPeakReliefC * 9) / 5).toFixed(1)}°F` : `${simulation.estimatedIndoorPeakReliefC.toFixed(1)}°C`})
              </em>
            ) : null}
          </strong>
        </div>
        <div>
          <span>Flush / seal window</span>
          <strong>
            Seal {simulation.morningSealHour}:00 AM · Flush {simulation.eveningFlushHour > 12 ? `${simulation.eveningFlushHour - 12}:00 PM` : `${simulation.eveningFlushHour}:00 AM`}
          </strong>
        </div>
      </div>

      <div className="cp-diurnal-chart-wrap">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label="Illustrative 24-hour outdoor versus indoor cooling trajectory"
          className="cp-diurnal-svg"
          tabIndex={0}
          onMouseMove={(event) => handleSvgPointer(event.clientX, event.currentTarget)}
          onClick={(event) => handleSvgPointer(event.clientX, event.currentTarget)}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              setActiveHour((h) => Math.min(24, h + 1));
            } else if (event.key === "ArrowLeft") {
              event.preventDefault();
              setActiveHour((h) => Math.max(5, h - 1));
            }
          }}
        >
          {windowBands.map((band, index) => (
            <g key={`${band.kind}-${index}`}>
              <rect
                x={xScale(band.start)}
                y={MARGIN.top}
                width={Math.max(4, xScale(band.end) - xScale(band.start))}
                height={HEIGHT - MARGIN.top - MARGIN.bottom}
                fill={band.kind === "flush" ? "rgba(13, 148, 136, 0.08)" : "rgba(217, 119, 6, 0.08)"}
              />
              {xScale(band.end) - xScale(band.start) > 54 ? (
                <text
                  x={(xScale(band.start) + xScale(band.end)) / 2}
                  y={MARGIN.top + 13}
                  textAnchor="middle"
                  className="cp-svg-band-label"
                  fill={band.kind === "flush" ? "#0f766e" : "#b45309"}
                >
                  {band.label}
                </text>
              ) : null}
            </g>
          ))}

          {yTicks.map((tick) => (
            <g key={tick}>
              <line
                x1={MARGIN.left}
                x2={WIDTH - MARGIN.right}
                y1={yScale(tick)}
                y2={yScale(tick)}
                stroke="rgba(16, 32, 51, 0.08)"
              />
              <text
                x={MARGIN.left - 8}
                y={yScale(tick) + 4}
                textAnchor="end"
                className="cp-svg-axis-text"
              >
                {useFahrenheit ? `${celsiusToFahrenheit(tick).toFixed(0)}°` : `${tick}°`}
              </text>
            </g>
          ))}

          {xTicks.map((tick) => {
            const label = tick === 24 ? "12 AM" : tick === 12 ? "12 PM" : tick > 12 ? `${tick - 12} PM` : `${tick} AM`;
            return (
              <g key={tick}>
                <line
                  x1={xScale(tick)}
                  x2={xScale(tick)}
                  y1={HEIGHT - MARGIN.bottom}
                  y2={HEIGHT - MARGIN.bottom + 5}
                  stroke="rgba(16, 32, 51, 0.2)"
                />
                <text
                  x={xScale(tick)}
                  y={HEIGHT - 10}
                  textAnchor="middle"
                  className="cp-svg-axis-text"
                >
                  {label}
                </text>
              </g>
            );
          })}

          <path d={reliefAreaPath} fill="rgba(11, 98, 91, 0.14)" />
          <path d={outdoorPath} fill="none" stroke="#c2410c" strokeWidth="2" strokeDasharray="4 3" />
          <path d={unmitigatedPath} fill="none" stroke="#64748b" strokeWidth="1.75" strokeDasharray="2 3" />
          <path d={plannedPath} fill="none" stroke="#0b625b" strokeWidth="2.75" />

          {activePoint ? (
            <g>
              <line
                x1={xScale(activePoint.hour)}
                x2={xScale(activePoint.hour)}
                y1={MARGIN.top}
                y2={HEIGHT - MARGIN.bottom}
                stroke="#075985"
                strokeWidth="1.25"
                strokeDasharray="3 3"
              />
              <circle cx={xScale(activePoint.hour)} cy={yScale(activePoint.outdoorC)} r="4" fill="#c2410c" stroke="#fff" strokeWidth="1.5" />
              <circle cx={xScale(activePoint.hour)} cy={yScale(activePoint.unmitigatedIndoorC)} r="3.5" fill="#64748b" stroke="#fff" strokeWidth="1.5" />
              <circle cx={xScale(activePoint.hour)} cy={yScale(activePoint.plannedIndoorC)} r="4.5" fill="#0b625b" stroke="#fff" strokeWidth="1.5" />
            </g>
          ) : null}
        </svg>
      </div>

      <div className="cp-diurnal-legend">
        <span><i className="cp-swatch-outdoor" aria-hidden="true" /> Outdoor curve (illustrative)</span>
        <span><i className="cp-swatch-unmitigated" aria-hidden="true" /> Unshaded indoor</span>
        <span><i className="cp-swatch-planned" aria-hidden="true" /> With selected actions</span>
      </div>

      {activePoint ? (
        <div className="cp-diurnal-readout" aria-live="polite">
          <div className="cp-diurnal-readout-time">
            <strong>{activePoint.label}</strong>
            <span>Outdoor {formatTemp(activePoint.outdoorC, useFahrenheit)} · Unshaded indoor {formatTemp(activePoint.unmitigatedIndoorC, useFahrenheit)} · Planned {formatTemp(activePoint.plannedIndoorC, useFahrenheit)}</span>
          </div>
          <p>{activePoint.guidance}</p>
        </div>
      ) : null}

      <p className="cp-diurnal-disclaimer">
        Illustrative physics guide based on Boston study baseline temperatures and urban building lag—never a live forecast, indoor thermometer, or medical advice.
      </p>
    </div>
  );
}
