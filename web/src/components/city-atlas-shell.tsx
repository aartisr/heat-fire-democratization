import { Component, lazy, Suspense, useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { CityMapData, ScenarioRecord } from "../lib/types";

const CityHeatMap = lazy(() => import("../components/city-heat-map").then((module) => ({ default: module.CityHeatMap })));

type CityAtlasShellProps = {
  data: CityMapData | undefined;
  scenarios?: ScenarioRecord[];
  cityName: string;
  loading: boolean;
  error?: unknown;
  summary: string;
  onActivate: () => void;
  onMapRefresh: () => void;
  onRetry?: () => void;
  forceActivated?: boolean;
  title?: string;
  readyTitle?: string;
  readyBody?: string;
  emptyMessage?: string;
};

type AtlasErrorBoundaryProps = {
  children: ReactNode;
  onRetry?: () => void;
  resetKey: string;
};

type AtlasErrorBoundaryState = {
  hasError: boolean;
  message: string;
};

class AtlasErrorBoundary extends Component<AtlasErrorBoundaryProps, AtlasErrorBoundaryState> {
  state: AtlasErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): AtlasErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "Unable to initialize interactive map view.",
    };
  }

  componentDidUpdate(prevProps: AtlasErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: "" });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="panel-card nested-card">
          <strong>Map rendering interrupted</strong>
          <p className="muted">{this.state.message}</p>
          {this.props.onRetry ? (
            <button
              type="button"
              className="button-link secondary"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                this.props.onRetry?.();
              }}
            >
              Retry loading atlas
            </button>
          ) : null}
        </div>
      );
    }
    return this.props.children;
  }
}

function hasRenderableMapGeometry(data: CityMapData | undefined): boolean {
  if (!data) {
    return false;
  }
  return Boolean(
    data.boundaryGeojson
    || data.studyAreaGeojson
    || data.heatGeojson
    || data.accessGeojson
    || data.heatZones.length > 0
    || data.accessZones.length > 0
    || data.thermalSources.length > 0,
  );
}

export function CityAtlasShell({
  data,
  scenarios,
  cityName,
  loading,
  error,
  summary,
  onActivate,
  onMapRefresh,
  onRetry,
  forceActivated = false,
  title = `Where should ${cityName} look closer?`,
  readyTitle = "Start with the highlighted areas.",
  readyBody = "Choose a layer, inspect one area, then decide if a scenario is worth exploring.",
  emptyMessage = "Map data is not available for this city yet.",
}: CityAtlasShellProps) {
  const [activated, setActivated] = useState(false);

  useEffect(() => {
    if (forceActivated) {
      setActivated(true);
    }
  }, [forceActivated]);

  const errorMessage = error instanceof Error ? error.message : error ? String(error) : null;
  const hasGeometry = hasRenderableMapGeometry(data);

  return (
    <article id="city-atlas" className="panel-card premium-section-card premium-atlas-shell-card">
      <div className="atlas-shell">
        <div className="atlas-shell-intro">
          <div className="atlas-shell-copy">
            <div className="eyebrow">Your first answer</div>
            <h2>{title}</h2>
            <p className="muted">{summary}</p>
          </div>
          {!activated ? (
            <div className="atlas-shell-actions">
              <button
                type="button"
                className="button-link"
                onClick={() => {
                  setActivated(true);
                  onActivate();
                }}
              >
                Show the city atlas
              </button>
              <p className="muted">The map opens only when you ask for it, so this page stays fast and focused.</p>
            </div>
          ) : (
            <div className="atlas-shell-state">
              <strong>{readyTitle}</strong>
              <p className="muted">{readyBody}</p>
            </div>
          )}
        </div>
        <div className="atlas-shell-body">
          {loading && activated ? (
            <p className="muted">Loading geographic city atlas...</p>
          ) : errorMessage && activated && !data ? (
            <div className="panel-card nested-card">
              <strong>Unable to load city map layers</strong>
              <p className="muted">{errorMessage}</p>
              <button
                type="button"
                className="button-link secondary"
                onClick={() => (onRetry ? onRetry() : onMapRefresh())}
              >
                Retry loading atlas
              </button>
            </div>
          ) : data && hasGeometry && activated ? (
            <AtlasErrorBoundary
              resetKey={`${data.cityId}:${data.heatZones.length}:${data.accessZones.length}:${data.thermalSources.length}`}
              onRetry={onRetry ?? onMapRefresh}
            >
              <Suspense fallback={<p className="muted">Loading geographic city atlas...</p>}>
                {/* A city change is a new map document, not an in-place layer
                    mutation. Remounting prevents MapLibre sources, lens state,
                    and async static-asset upgrades from crossing city scope. */}
                <CityHeatMap key={data.cityId} data={data} scenarios={scenarios} onMapRefresh={onMapRefresh} />
              </Suspense>
            </AtlasErrorBoundary>
          ) : activated ? (
            <p className="muted">{emptyMessage}</p>
          ) : (
            <details className="atlas-shell-preview">
              <summary>What you will learn from the atlas</summary>
              <p>Which areas combine heat and weak cooling access, what evidence supports that signal, and what you can explore next. The atlas keeps observed inputs, derived analysis, and planning simplifications distinct.</p>
            </details>
          )}
        </div>
      </div>
    </article>
  );
}
