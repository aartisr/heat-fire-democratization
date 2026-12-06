import { useMemo } from "react";

export type HeatTierId = "critical" | "elevated" | "moderate" | "low";

export type HeatTierDefinition = {
  id: HeatTierId;
  label: string;
  rangeLabel: string;
  color: string;
  borderColor: string;
  description: string;
  min: number;
  max: number;
};

export const HEAT_TIERS: HeatTierDefinition[] = [
  {
    id: "critical",
    label: "Critical Heat-Pressure",
    rangeLabel: "≥ 72%",
    color: "#db684a",
    borderColor: "#b94a2e",
    description: "Acute heat-pressure hotspot & bottleneck",
    min: 0.72,
    max: 1.0,
  },
  {
    id: "elevated",
    label: "Elevated Heat Stress",
    rangeLabel: "55–71%",
    color: "#f6c76a",
    borderColor: "#d9a53b",
    description: "High exposure corridor; shade needed",
    min: 0.55,
    max: 0.72,
  },
  {
    id: "moderate",
    label: "Moderate Priority",
    rangeLabel: "34–54%",
    color: "#a8c7e4",
    borderColor: "#7ea4c7",
    description: "Intermediate thermal buffer",
    min: 0.34,
    max: 0.55,
  },
  {
    id: "low",
    label: "Baseline / Cooler",
    rangeLabel: "< 34%",
    color: "#e8eff8",
    borderColor: "#c5d7ea",
    description: "Lower modeled heat priority",
    min: 0.0,
    max: 0.34,
  },
];

export function getHeatTier(value: number): HeatTierId {
  if (value < 0.34) return "low";
  if (value < 0.55) return "moderate";
  if (value < 0.72) return "elevated";
  return "critical";
}

export type TierStats = Record<HeatTierId, { count: number; pct: number }> & { total: number };

export function computeTierStats(priority: ArrayLike<number>): TierStats {
  const total = priority.length;
  let critical = 0;
  let elevated = 0;
  let moderate = 0;
  let low = 0;

  for (let i = 0; i < total; i += 1) {
    const v = priority[i];
    if (v >= 0.72) critical += 1;
    else if (v >= 0.55) elevated += 1;
    else if (v >= 0.34) moderate += 1;
    else low += 1;
  }

  return {
    critical: { count: critical, pct: total ? Math.round((critical / total) * 100) : 0 },
    elevated: { count: elevated, pct: total ? Math.round((elevated / total) * 100) : 0 },
    moderate: { count: moderate, pct: total ? Math.round((moderate / total) * 100) : 0 },
    low: { count: low, pct: total ? Math.round((low / total) * 100) : 0 },
    total,
  };
}

export type HeatmapInteractiveLegendProps = {
  visibleTiers: Record<HeatTierId, boolean>;
  onToggleTier: (id: HeatTierId) => void;
  onSetAllTiers: (visible: boolean) => void;
  onSelectHotspotsOnly: () => void;
  onSelectCriticalOnly: () => void;
  onInvertTiers: () => void;
  onSoloTier: (id: HeatTierId) => void;
  maskMode: "mask" | "dim";
  onToggleMaskMode: () => void;
  hoveredTier: HeatTierId | null;
  onHoverTier: (id: HeatTierId | null) => void;
  tierStats: TierStats;
  view: "zone" | "network";
};

export function HeatmapInteractiveLegend({
  visibleTiers,
  onToggleTier,
  onSetAllTiers,
  onSelectHotspotsOnly,
  onSelectCriticalOnly,
  onInvertTiers,
  onSoloTier,
  maskMode,
  onToggleMaskMode,
  hoveredTier,
  onHoverTier,
  tierStats,
  view,
}: HeatmapInteractiveLegendProps) {
  const visibleCount = useMemo(
    () => Object.values(visibleTiers).filter(Boolean).length,
    [visibleTiers],
  );

  const visibleAreaPct = useMemo(() => {
    let pct = 0;
    for (const tier of HEAT_TIERS) {
      if (visibleTiers[tier.id]) {
        pct += tierStats[tier.id].pct;
      }
    }
    return Math.min(100, pct);
  }, [tierStats, visibleTiers]);

  const isFiltering = visibleCount < 4;

  return (
    <div className="mitigation-interactive-legend" aria-label="Interactive heatmap legend and threshold filters">
      <div className="mitigation-legend-header">
        <div className="mitigation-legend-heading-text">
          <div className="mitigation-legend-title-row">
            <strong>Interactive Heatmap Legend</strong>
            <span className="mitigation-legend-count-badge tabular-nums">
              {visibleCount} of 4 tiers visible ({visibleAreaPct}% area)
            </span>
          </div>
          <p className="mitigation-legend-subtitle">
            Click any heat intensity tier to toggle its overlay visibility in real time. Place actions to observe live cooling shifts.
          </p>
        </div>

        <div className="mitigation-legend-actions">
          <div className="mitigation-legend-presets" role="group" aria-label="Threshold filter presets">
            <button
              type="button"
              className={`mitigation-preset-btn ${visibleCount === 4 ? "is-active" : ""}`}
              onClick={() => onSetAllTiers(true)}
              title="Show all 4 heat intensity thresholds"
            >
              All tiers
            </button>
            <button
              type="button"
              className={`mitigation-preset-btn ${visibleTiers.critical && visibleTiers.elevated && !visibleTiers.moderate && !visibleTiers.low ? "is-active" : ""}`}
              onClick={onSelectHotspotsOnly}
              title="Show only Elevated and Critical heat zones (≥ 55%)"
            >
              Hotspots (≥ 55%)
            </button>
            <button
              type="button"
              className={`mitigation-preset-btn ${visibleTiers.critical && !visibleTiers.elevated && !visibleTiers.moderate && !visibleTiers.low ? "is-active" : ""}`}
              onClick={onSelectCriticalOnly}
              title="Isolate only the Critical heat-pressure zone (≥ 72%)"
            >
              Critical (≥ 72%)
            </button>
            <button
              type="button"
              className="mitigation-preset-btn secondary"
              onClick={onInvertTiers}
              title="Invert threshold visibility"
            >
              Invert
            </button>
          </div>

          <button
            type="button"
            className="mitigation-mask-mode-toggle"
            onClick={onToggleMaskMode}
            title={`Current mode: ${maskMode === "mask" ? "Masking out hidden cells (clean cutout)" : "Dimming hidden cells (ghost backdrop)"}`}
          >
            <span>Overlay style:</span>
            <strong>{maskMode === "mask" ? "Mask cutout" : "Dim ghost"}</strong>
          </button>
        </div>
      </div>

      <div className="mitigation-legend-tiers-grid" role="group" aria-label="Heat intensity thresholds">
        {HEAT_TIERS.map((tier) => {
          const isVisible = visibleTiers[tier.id];
          const isHovered = hoveredTier === tier.id;
          const stats = tierStats[tier.id];

          return (
            <div
              key={tier.id}
              className={`mitigation-legend-tier-card ${isVisible ? "is-visible" : "is-hidden"} ${isHovered ? "is-hovered" : ""}`}
              onMouseEnter={() => onHoverTier(tier.id)}
              onMouseLeave={() => onHoverTier(null)}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={isVisible}
                className="mitigation-legend-tier-main"
                onClick={() => onToggleTier(tier.id)}
                title={`${isVisible ? "Hide" : "Show"} ${tier.label} (${tier.rangeLabel})`}
              >
                <span
                  className="mitigation-legend-swatch"
                  style={{
                    backgroundColor: tier.color,
                    borderColor: tier.borderColor,
                    opacity: isVisible ? 1 : 0.35,
                  }}
                  aria-hidden="true"
                />

                <div className="mitigation-legend-tier-info">
                  <div className="mitigation-legend-tier-title-row">
                    <strong className="mitigation-legend-tier-name">{tier.label}</strong>
                    <span className="mitigation-legend-range-tag tabular-nums">{tier.rangeLabel}</span>
                  </div>
                  <span className="mitigation-legend-tier-desc">{tier.description}</span>
                  <div className="mitigation-legend-meter-wrap" aria-hidden="true">
                    <div
                      className="mitigation-legend-meter-fill"
                      style={{
                        width: `${Math.max(4, stats.pct)}%`,
                        backgroundColor: tier.color,
                        opacity: isVisible ? 0.9 : 0.3,
                      }}
                    />
                  </div>
                </div>

                <div className="mitigation-legend-tier-stats">
                  <strong className="mitigation-legend-stat-pct tabular-nums">{stats.pct}%</strong>
                  <span className="mitigation-legend-stat-count tabular-nums">{stats.count} cells</span>
                  <span className={`mitigation-legend-pill ${isVisible ? "status-on" : "status-off"}`}>
                    {isVisible ? "Active" : "Hidden"}
                  </span>
                </div>
              </button>

              <button
                type="button"
                className="mitigation-legend-solo-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onSoloTier(tier.id);
                }}
                title={`Isolate ${tier.label} only`}
              >
                Solo
              </button>
            </div>
          );
        })}
      </div>

      {isFiltering ? (
        <div className="mitigation-legend-filter-banner" role="status">
          <span>
            <strong>Filtered View Active:</strong> Showing {visibleCount} of 4 heat intensity thresholds ({visibleAreaPct}% of neighborhood modeled area).
          </span>
          <button type="button" className="text-button" onClick={() => onSetAllTiers(true)}>
            Reset to all thresholds
          </button>
        </div>
      ) : null}

      <div className="mitigation-legend-aux-row" aria-label="Additional canvas elements">
        <span className="mitigation-legend-aux-item">
          <i className="placement-dot" aria-hidden="true" />
          <span>Modeled Mitigation Extent (action radius)</span>
        </span>
        <span className="mitigation-legend-aux-item">
          <span className="mitigation-legend-marker-glyph" aria-hidden="true">📍</span>
          <span>Intervention Placement Pin</span>
        </span>
        {view === "network" ? (
          <span className="mitigation-legend-aux-item">
            <i className="network-link-key" aria-hidden="true" />
            <span>Active Corridor Links (green = mitigated bridge)</span>
          </span>
        ) : (
          <span className="mitigation-legend-aux-item">
            <span className="mitigation-legend-drag-hint">Tip: Drag placed markers on the canvas to compare placement cooling in real time</span>
          </span>
        )}
      </div>
    </div>
  );
}
