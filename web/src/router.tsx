import { Suspense, createContext, lazy, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  Outlet,
  Link,
  createRootRoute,
  createRoute,
  createRouter,
  useRouterState,
} from "@tanstack/react-router";
import type { ErrorComponentProps } from "@tanstack/react-router";

import { capturePageView } from "./lib/analytics";
import { defaultSeo, setPageSeo } from "./lib/seo";
import { GuidedJourney } from "./components/guided-journey";
import { PWAInstallButton } from "./components/pwa-controls";
import { CitySwitcher } from "./components/city-switcher";
const HomePage = lazy(() => import("./routes/home").then((module) => ({ default: module.HomePage })));
const CitiesPage = lazy(() => import("./routes/cities").then((module) => ({ default: module.CitiesPage })));
const CityDetailPage = lazy(() => import("./routes/city-detail").then((module) => ({ default: module.CityDetailPage })));
const ExportsPage = lazy(() => import("./routes/exports").then((module) => ({ default: module.ExportsPage })));
const ModesPage = lazy(() => import("./routes/modes").then((module) => ({ default: module.ModesPage })));
const ScenariosPage = lazy(() => import("./routes/scenarios").then((module) => ({ default: module.ScenariosPage })));
const RunsPage = lazy(() => import("./routes/runs").then((module) => ({ default: module.RunsPage })));
const RunDetailPage = lazy(() => import("./routes/run-detail").then((module) => ({ default: module.RunDetailPage })));
const RobustnessPage = lazy(() => import("./routes/robustness").then((module) => ({ default: module.RobustnessPage })));
const MitigationLabPage = lazy(() => import("./routes/mitigation-lab").then((module) => ({ default: module.MitigationLabPage })));
const ContactPage = lazy(() => import("./routes/contact").then((module) => ({ default: module.ContactPage })));
const AddressPlanPage = lazy(() => import("./routes/address-plan").then((module) => ({ default: module.AddressPlanPage })));
const SolutionSuitePage = lazy(() => import("./routes/solution-suite").then((module) => ({ default: module.SolutionSuitePage })));

function withPageSuspense(node: React.ReactNode) {
  return (
    <Suspense fallback={<section className="panel-card premium-section-card route-loading" aria-live="polite"><span className="route-loading-orb" aria-hidden="true" /><p>Opening your workspace…</p></section>}>
      {node}
    </Suspense>
  );
}

function RouteErrorFallback({ error, reset }: ErrorComponentProps) {
  useEffect(() => {
    console.error("Route render failed", error);
  }, [error]);

  return (
    <main className="route-error-page" role="alert">
      <section className="panel-card route-error-card">
        <div className="eyebrow">This view could not be completed</div>
        <h1>The workspace hit an unexpected data-format error.</h1>
        <p>
          Your data has not been changed. Retry the view; if the API was just restarted or updated,
          a fresh request will replace the incompatible response.
        </p>
        <div className="quick-links">
          <button type="button" className="button-link" onClick={reset}>Try again</button>
          <a className="button-link secondary" href="/cities">Return to cities</a>
        </div>
      </section>
    </main>
  );
}

function validateScenariosSearch(search: Record<string, unknown>) {
  return {
    cityId: typeof search.cityId === "string" ? search.cityId : undefined,
    budgetUsd: typeof search.budgetUsd === "number"
      ? search.budgetUsd
      : typeof search.budgetUsd === "string" && Number.isFinite(Number(search.budgetUsd))
        ? Number(search.budgetUsd)
        : undefined,
    focus: typeof search.focus === "string" ? search.focus : undefined,
    sourceLayer: typeof search.sourceLayer === "string" ? search.sourceLayer : undefined,
    selectedLabel: typeof search.selectedLabel === "string" ? search.selectedLabel : undefined,
  };
}

type CityDetailView = "read" | "explore" | "audit";

function validateCityDetailSearch(search: Record<string, unknown>): { view?: CityDetailView } {
  const view = search.view;
  return {
    view: view === "explore" || view === "audit" || view === "read" ? view : undefined,
  };
}

const baseScenarioSearch = {
  cityId: undefined,
  budgetUsd: undefined,
  focus: undefined,
  sourceLayer: undefined,
  selectedLabel: undefined,
};

const navItems: Array<{
  label: string;
  shortLabel: string;
  to: "/" | "/modes" | "/cities" | "/scenarios" | "/exports" | "/runs" | "/solution-suite";
  search?: typeof baseScenarioSearch;
}> = [
  { label: "Overview", shortLabel: "OV", to: "/" },
  { label: "Choose a path", shortLabel: "PA", to: "/modes" },
  { label: "Cities", shortLabel: "CI", to: "/cities" },
  { label: "Scenarios", shortLabel: "SC", to: "/scenarios", search: baseScenarioSearch },
];

const secondaryNavItems: Array<{
  label: string;
  shortLabel: string;
  to: "/modes" | "/exports" | "/runs" | "/robustness" | "/mitigation-lab" | "/contact" | "/address-plan" | "/solution-suite";
  search?: typeof baseScenarioSearch;
}> = [
  { label: "Mitigation lab", shortLabel: "ML", to: "/mitigation-lab" },
  { label: "My cooling plan", shortLabel: "CP", to: "/address-plan" },
  { label: "Evidence-to-Action Suite", shortLabel: "ES", to: "/solution-suite" },
  { label: "Robustness lab", shortLabel: "RL", to: "/robustness" },
  { label: "Exports", shortLabel: "EX", to: "/exports" },
  { label: "Run history", shortLabel: "RH", to: "/runs" },
  { label: "Collaborate", shortLabel: "CO", to: "/contact" },
];

const SIDEBAR_MIN_WIDTH = 240;
const SIDEBAR_MAX_WIDTH = 420;
const SIDEBAR_STEP = 16;
const SIDEBAR_LARGE_STEP = 32;
const SIDEBAR_PRESETS = [240, 280, 320, 380, 420];

function clampSidebarWidth(width: number) {
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width));
}

function formatRouteSegment(segment: string) {
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function nextSidebarPreset(currentWidth: number) {
  const nextPreset = SIDEBAR_PRESETS.find((preset) => preset > currentWidth + 4);
  return nextPreset ?? SIDEBAR_PRESETS[0];
}

type AppShellLayoutState = {
  sidebarCollapsed: boolean;
  sidebarWidth: number;
};

const AppShellLayoutContext = createContext<AppShellLayoutState>({
  sidebarCollapsed: false,
  sidebarWidth: 280,
});

export function useAppShellLayout() {
  return useContext(AppShellLayoutContext);
}

function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(280);
  const appShellRef = useRef<HTMLDivElement | null>(null);
  const resizeStateRef = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null);

  useEffect(() => {
    const pages: Record<string, { title: string; description: string; keywords: string[] }> = {
      "/": defaultSeo,
      "/cities": {
        title: "Cities and heat evidence | Urban Heat Democratization",
        description: "Explore city heat evidence, data readiness, and transparent public-interest urban heat workflows.",
        keywords: ["city heat maps", "urban heat data", "heat equity"],
      },
      "/scenarios": {
        title: "Urban heat mitigation scenarios | Urban Heat Democratization",
        description: "Explore transparent, cost-aware urban heat mitigation scenarios and their stated assumptions.",
        keywords: ["heat mitigation scenarios", "urban cooling", "climate adaptation"],
      },
      "/modes": {
        title: "Urban heat learning paths | Urban Heat Democratization",
        description: "Choose an accessible learning and planning path for understanding local heat, evidence, and action.",
        keywords: ["urban heat education", "heat resilience", "climate literacy"],
      },
      "/exports": {
        title: "Urban heat data exports | Urban Heat Democratization",
        description: "Access transparent urban heat planning exports and supporting evidence artifacts.",
        keywords: ["urban heat data", "open climate data", "heat planning"],
      },
      "/robustness": {
        title: "Urban heat robustness lab | Urban Heat Democratization",
        description: "Explore a transparent synthetic demonstration of spectral, reliability, and percolation reasoning for urban heat planning.",
        keywords: ["urban heat science", "network robustness", "percolation analysis"],
      },
      "/mitigation-lab": {
        title: "Interactive heat-mitigation lab | Urban Heat Democratization",
        description: "Explore bounded, synthetic heat-mitigation planning relationships without making a temperature forecast.",
        keywords: ["heat mitigation lab", "urban shade planning", "cooling interventions"],
      },
      "/contact": {
        title: "Collaborate on urban heat action | Urban Heat Democratization",
        description: "A clear path for communities, mentors, public partners, and researchers to contribute to accountable urban heat work.",
        keywords: ["urban heat collaboration", "climate resilience partnership", "heat equity community", "urban heat research mentorship"],
      },
      "/runs": {
        title: "Urban heat run history | Urban Heat Democratization",
        description: "Review transparent urban heat workflow executions, artifacts, and logs.",
        keywords: ["urban heat runs", "reproducible climate science", "data provenance"],
      },
      "/solution-suite": {
        title: "Urban Heat Solution Suite & GIS Tools | Urban Heat Democratization",
        description: "Interactive GIS API playgrounds, OSM infrastructure query builders, sensor validation benches, and federal climate grant generators.",
        keywords: ["urban heat GIS tools", "microclimate sensor validation", "climate grant generator", "OSM heat infrastructure"],
      },
      "/address-plan": {
        title: "Your cooling action plan | Urban Heat Democratization",
        description: "Build a privacy-first, evidence-bounded starting plan for heat safety, local observation, and collective cooling action.",
        keywords: ["heat action plan", "cooling action", "urban heat guidance", "heat safety"],
      },
    };
    const page = pathname.startsWith("/cities/")
      ? {
          title: "Boston urban heat study | Urban Heat Democratization",
          description: "Inspect Boston urban heat and cooling-access evidence with source context, caveats, and transparent planning tools.",
          keywords: ["Boston urban heat", "Boston heat map", "cooling access Boston", "heat equity"],
        }
      : pages[pathname] ?? {
          title: "Urban heat planning workspace | Urban Heat Democratization",
          description: "A transparent public-interest workspace for urban heat evidence and climate-resilient planning.",
          keywords: defaultSeo.keywords,
        };
    setPageSeo({ ...page, path: pathname });
    capturePageView(pathname);
  }, [pathname]);

  useEffect(() => {
    const stored = window.localStorage.getItem("uhd.sidebar.collapsed");
    const storedWidth = window.localStorage.getItem("uhd.sidebar.width");
    const storedTouched = window.localStorage.getItem("uhd.sidebar.user-touched");
    if (stored === "true") setSidebarCollapsed(true);
    if (storedWidth && Number.isFinite(Number(storedWidth))) {
      setSidebarWidth(clampSidebarWidth(Number(storedWidth)));
    }
    if (!storedTouched && pathname.startsWith("/cities/")) {
      setSidebarCollapsed(true);
    }
  }, [pathname]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable = target && (
        target.tagName === "INPUT"
        || target.tagName === "TEXTAREA"
        || target.tagName === "SELECT"
        || target.isContentEditable
      );
      if (isEditable) {
        return;
      }
      if (event.key === "[") {
        setSidebarCollapsed(true);
        window.localStorage.setItem("uhd.sidebar.user-touched", "true");
      }
      if (event.key === "]") {
        setSidebarCollapsed(false);
        window.localStorage.setItem("uhd.sidebar.user-touched", "true");
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("uhd.sidebar.collapsed", sidebarCollapsed ? "true" : "false");
  }, [sidebarCollapsed]);

  useEffect(() => {
    window.localStorage.setItem("uhd.sidebar.width", String(sidebarWidth));
  }, [sidebarWidth]);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const resizeState = resizeStateRef.current;
      if (!resizeState || resizeState.pointerId !== event.pointerId) {
        return;
      }
      const nextWidth = resizeState.startWidth + (event.clientX - resizeState.startX);
      setSidebarWidth(clampSidebarWidth(nextWidth));
    };

    const finishResize = () => {
      if (resizeStateRef.current) {
        window.localStorage.setItem("uhd.sidebar.user-touched", "true");
      }
      resizeStateRef.current = null;
      document.body.classList.remove("is-resizing-sidebar");
    };

    const onPointerUp = (event: PointerEvent) => {
      const resizeState = resizeStateRef.current;
      if (!resizeState || resizeState.pointerId !== event.pointerId) {
        return;
      }
      finishResize();
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", finishResize);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", finishResize);
    };
  }, []);

  useEffect(() => {
    appShellRef.current?.style.setProperty("--sidebar-width", `${sidebarWidth}px`);
  }, [sidebarWidth]);

  const toggleSidebar = (collapsed: boolean | ((value: boolean) => boolean)) => {
    window.localStorage.setItem("uhd.sidebar.user-touched", "true");
    setSidebarCollapsed(collapsed);
  };

  const isSecondaryActive = useMemo(() => {
    return secondaryNavItems.some(
      (item) => item.to === pathname || (item.to === "/runs" && pathname.startsWith("/runs/"))
    );
  }, [pathname]);

  const currentView = useMemo(() => {
    if (pathname.startsWith("/cities/")) {
      const cityId = pathname.split("/")[2] ?? "city";
      return {
        title: "City Atlas",
        description: "Inspect local heat layers, vegetation cover, and boundary-level cooling access.",
        trail: ["Cities", formatRouteSegment(cityId), "City Atlas"],
      };
    }
    if (pathname.startsWith("/runs/")) {
      return {
        title: "Run Detail",
        description: "Audit execution metadata, step logs, and outputs to validate reproducibility.",
        trail: ["Run history", "Run detail"],
      };
    }
    const allNav = [...navItems, ...secondaryNavItems];
    const nav = allNav.find((item) => item.to === pathname);
    if (nav) {
      const descriptions: Record<string, string> = {
        "/": "Start from a clear community baseline, then explore cities, scenarios, and actionable cooling plans.",
        "/modes": "Select your role lens — community advocate, public planner, student researcher, or data scientist.",
        "/cities": "Explore city heat evidence, boundary readiness, and transparent public-interest workflows.",
        "/scenarios": "Compare cost-bounded cooling investments across canopy, cool surfaces, and shade structures.",
        "/mitigation-lab": "Interactive Cheeger spectral graph bottlenecks, thermal heatmaps, and bounded shade modeling.",
        "/address-plan": "Privacy-first, evidence-bounded starting plan for neighborhood heat safety and cooling action.",
        "/solution-suite": "Professional GIS tools, Overpass OSM queries, sensor bench, spectral graph exports, and federal grants.",
        "/robustness": "Synthetic demonstration of spectral, reliability, and percolation reasoning for network resilience.",
        "/exports": "Download open GeoJSON, spectral matrices, scenario summaries, and reproducibility artifacts.",
        "/runs": "Review workflow executions, model parameters, and verifiable run artifacts.",
        "/contact": "Join as a community partner, contributor, researcher, or mentor to advance urban heat resilience.",
      };
      return {
        title: nav.label,
        description: descriptions[nav.to] ?? "Use a single workflow that stays readable from evidence to action.",
        trail: nav.to === "/" ? ["Overview"] : ["Workspace", nav.label],
      };
    }
    return {
      title: "Urban Heat Workspace",
      description: "Use a single workflow that stays readable from evidence to action.",
      trail: ["Workspace"],
    };
  }, [pathname]);

  const cityIdFromPath = pathname.startsWith("/cities/") ? pathname.split("/")[2] : undefined;

  const shellLayoutValue = useMemo(() => ({ sidebarCollapsed, sidebarWidth }), [sidebarCollapsed, sidebarWidth]);

  return (
    <AppShellLayoutContext.Provider value={shellLayoutValue}>
      <div
        ref={appShellRef}
        className={`app-shell ${sidebarCollapsed ? "app-shell-collapsed" : ""} app-shell-editorial`.trim()}
      >
        <aside className={`app-sidebar ${sidebarCollapsed ? "collapsed" : ""}`}>
          <div className="app-sidebar-top">
            <Link
              to="/"
              preload="intent"
              className="brand-card brand-home-link"
              aria-label="Urban Heat Democratization home"
              title="Go to Urban Heat Democratization overview"
            >
              <div className="brand-mark"><img src="/favicon.svg" alt="Urban Heat Democratization" /></div>
              {!sidebarCollapsed ? (
                <div>
                  <div className="brand-title">Urban Heat Democratization</div>
                  <div className="brand-subtitle">Heat planning, made clear</div>
                </div>
              ) : null}
            </Link>
            <button
              type="button"
              className="sidebar-toggle"
              onClick={() => toggleSidebar((value) => !value)}
              aria-label={sidebarCollapsed ? "Expand menu" : "Collapse menu"}
              title={sidebarCollapsed ? "Expand menu" : "Collapse menu"}
            >
              {sidebarCollapsed ? ">>" : "<<"}
            </button>
          </div>
          <details key={pathname} className="app-mobile-nav">
            <summary>
              <span>Navigate</span>
              <strong>{currentView.title}</strong>
            </summary>
            <nav aria-label="Mobile workspace navigation">
              {[...navItems, ...secondaryNavItems].map((item) => (
                <Link
                  key={`mobile-${item.to}`}
                  to={item.to}
                  search={item.search}
                  preload="intent"
                  activeProps={{ "aria-current": "page" }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </details>
          <nav className="app-nav">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                search={item.search}
                preload="intent"
                activeProps={{ "aria-current": "page" }}
                className={sidebarCollapsed ? "nav-link-collapsed" : undefined}
                title={sidebarCollapsed ? item.label : undefined}
              >
                {sidebarCollapsed ? item.shortLabel : item.label}
              </Link>
            ))}
            {!sidebarCollapsed ? (
              <details className="app-nav-more" open={isSecondaryActive || undefined}>
                <summary>Continue your workflow</summary>
                <div>
                  {secondaryNavItems.map((item) => (
                    <Link key={item.to} to={item.to} search={item.search} preload="intent" activeProps={{ "aria-current": "page" }}>
                      {item.label}
                    </Link>
                  ))}
                </div>
              </details>
            ) : (
              <div className="app-nav-collapsed-secondary" aria-label="Secondary workflow shortcuts">
                {secondaryNavItems.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    search={item.search}
                    preload="intent"
                    activeProps={{ "aria-current": "page" }}
                    className="nav-link-collapsed"
                    title={item.label}
                  >
                    {item.shortLabel}
                  </Link>
                ))}
              </div>
            )}
          </nav>
        </aside>
        {!sidebarCollapsed ? (
          <div
            className="sidebar-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize sidebar"
            tabIndex={0}
            onPointerDown={(event) => {
              resizeStateRef.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: sidebarWidth };
              document.body.classList.add("is-resizing-sidebar");
            }}
            onDoubleClick={() => {
              window.localStorage.setItem("uhd.sidebar.user-touched", "true");
              setSidebarWidth((currentWidth) => nextSidebarPreset(currentWidth));
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                const delta = event.shiftKey ? SIDEBAR_LARGE_STEP : SIDEBAR_STEP;
                window.localStorage.setItem("uhd.sidebar.user-touched", "true");
                setSidebarWidth((currentWidth) => clampSidebarWidth(currentWidth - delta));
                return;
              }
              if (event.key === "ArrowRight") {
                event.preventDefault();
                const delta = event.shiftKey ? SIDEBAR_LARGE_STEP : SIDEBAR_STEP;
                window.localStorage.setItem("uhd.sidebar.user-touched", "true");
                setSidebarWidth((currentWidth) => clampSidebarWidth(currentWidth + delta));
                return;
              }
              if (event.key === "Home") {
                event.preventDefault();
                window.localStorage.setItem("uhd.sidebar.user-touched", "true");
                setSidebarWidth(SIDEBAR_MIN_WIDTH);
                return;
              }
              if (event.key === "End") {
                event.preventDefault();
                window.localStorage.setItem("uhd.sidebar.user-touched", "true");
                setSidebarWidth(SIDEBAR_MAX_WIDTH);
              }
            }}
          />
        ) : null}
        <main className="app-main">
          {sidebarCollapsed ? (
            <button
              type="button"
              className="sidebar-restore"
              onClick={() => toggleSidebar(false)}
              aria-label="Open menu"
            >
              Menu
            </button>
          ) : null}
          <section className="app-main-toolbar" aria-label="Current workflow context">
            <div className="app-main-toolbar-copy">
              <nav className="app-main-breadcrumbs" aria-label="Breadcrumb">
                <ol>
                  {currentView.trail.map((item, index) => (
                    <li key={`${item}-${index}`} aria-current={index === currentView.trail.length - 1 ? "page" : undefined}>
                      {item}
                    </li>
                  ))}
                </ol>
              </nav>
            </div>
            <div className="app-main-toolbar-actions">
              {cityIdFromPath ? (
                <>
                  <CitySwitcher currentCityId={cityIdFromPath} />
                  <Link
                    to="/scenarios"
                    preload="intent"
                    search={{
                      cityId: cityIdFromPath,
                      budgetUsd: undefined,
                      focus: undefined,
                      sourceLayer: undefined,
                      selectedLabel: undefined,
                    }}
                    className="button-link secondary"
                  >
                    Open scenarios for this city
                  </Link>
                </>
              ) : null}
              {pathname === "/scenarios" ? (
                <>
                  <Link to="/mitigation-lab" preload="intent" className="button-link secondary">Mitigation Lab</Link>
                  <Link to="/cities/$cityId" params={{ cityId: "boston" }} preload="intent" className="button-link secondary">Boston Atlas</Link>
                </>
              ) : null}
              {pathname === "/mitigation-lab" ? (
                <>
                  <Link to="/address-plan" preload="intent" className="button-link secondary">My Cooling Plan</Link>
                  <Link to="/solution-suite" preload="intent" className="button-link secondary">Solution Suite</Link>
                </>
              ) : null}
              {pathname === "/address-plan" ? (
                <>
                  <Link to="/mitigation-lab" preload="intent" className="button-link secondary">Mitigation Lab</Link>
                  <Link to="/contact" preload="intent" className="button-link secondary">Collaborate</Link>
                </>
              ) : null}
              {pathname === "/solution-suite" ? (
                <Link to="/mitigation-lab" preload="intent" className="button-link secondary">Mitigation Lab</Link>
              ) : null}
              {pathname === "/robustness" ? (
                <Link to="/mitigation-lab" preload="intent" className="button-link secondary">Mitigation Lab</Link>
              ) : null}
              {pathname === "/exports" ? (
                <Link to="/scenarios" search={baseScenarioSearch} preload="intent" className="button-link secondary">Explore Scenarios</Link>
              ) : null}
              {pathname === "/modes" ? (
                <Link to="/cities" preload="intent" className="button-link secondary">Explore Cities</Link>
              ) : null}
              {pathname === "/contact" ? (
                <Link to="/address-plan" preload="intent" className="button-link secondary">My Cooling Plan</Link>
              ) : null}
              {pathname.startsWith("/runs/") ? (
                <Link to="/runs" preload="intent" className="button-link secondary">Back to run registry</Link>
              ) : null}
              <PWAInstallButton />
            </div>
          </section>
          <GuidedJourney pathname={pathname} />
          <Outlet />
          <footer className="app-attribution">
            <p className="app-mission">A public-interest workspace for seeing local heat patterns, understanding the evidence, and helping shape thoughtful action on cooling, shade, and public investment.</p>
            <div className="app-attribution-credit">
              <span>Urban Heat Democratization</span>
              <span aria-hidden="true">·</span>
              <span>Created by</span>
              <a href="https://ai-aarti.com/">Aarti S Ravikumar</a>
              <span aria-hidden="true">·</span>
              <a href="https://publications.ai-aarti.com/" target="_blank" rel="noreferrer">Publication record <span aria-hidden="true">↗</span></a>
            </div>
          </footer>
        </main>
      </div>
    </AppShellLayoutContext.Provider>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  errorComponent: RouteErrorFallback,
});

const indexRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: () => withPageSuspense(<HomePage />) });
const citiesRoute = createRoute({ getParentRoute: () => rootRoute, path: "cities", component: () => withPageSuspense(<CitiesPage />) });
const cityDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "cities/$cityId",
  validateSearch: validateCityDetailSearch,
  component: () => withPageSuspense(<CityDetailPage />),
});
const scenariosRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "scenarios",
  validateSearch: validateScenariosSearch,
  component: () => withPageSuspense(<ScenariosPage />),
});
const modesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "modes",
  component: () => withPageSuspense(<ModesPage />),
});
const exportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "exports",
  component: () => withPageSuspense(<ExportsPage />),
});
const runsRoute = createRoute({ getParentRoute: () => rootRoute, path: "runs", component: () => withPageSuspense(<RunsPage />) });
const runDetailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "runs/$runId",
  component: () => withPageSuspense(<RunDetailPage />),
});
const robustnessRoute = createRoute({ getParentRoute: () => rootRoute, path: "robustness", component: () => withPageSuspense(<RobustnessPage />) });
const mitigationLabRoute = createRoute({ getParentRoute: () => rootRoute, path: "mitigation-lab", component: () => withPageSuspense(<MitigationLabPage />) });
const contactRoute = createRoute({ getParentRoute: () => rootRoute, path: "contact", component: () => withPageSuspense(<ContactPage />) });
const addressPlanRoute = createRoute({ getParentRoute: () => rootRoute, path: "address-plan", component: () => withPageSuspense(<AddressPlanPage />) });
const solutionSuiteRoute = createRoute({ getParentRoute: () => rootRoute, path: "solution-suite", component: () => withPageSuspense(<SolutionSuitePage />) });

const routeTree = rootRoute.addChildren([
  indexRoute,
  modesRoute,
  citiesRoute,
  cityDetailRoute,
  scenariosRoute,
  exportsRoute,
  runsRoute,
  runDetailRoute,
  robustnessRoute,
  mitigationLabRoute,
  addressPlanRoute,
  contactRoute,
  solutionSuiteRoute,
]);

export const router = createRouter({ routeTree });

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
