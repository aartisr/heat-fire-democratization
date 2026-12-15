# Architecture and Maintainability Standard

## Current assessment

The repository has the right broad shape: domain calculations are mostly pure,
ports exist for repositories and data plugins, shared Zod schemas define API
contracts, and feature folders separate user workflows. The highest-value
maintainability risk was direct ownership of multihazard fixtures and source
status logic by the HTTP route layer. That coupling is now behind the injected
`MultihazardRepositoryPort`.

The architecture refactor is substantially complete: the former large UI/map
shells are decomposed, domain and adapter boundaries are explicit, and the
quality gate passes. Production readiness still has two deliberately separate
gates: browser-level visual/accessibility review and accountable onboarding of
real provider feeds. Neither should be represented as complete by unit tests.

Latest verification: 74 automated tests pass, 14 Playwright browser tests pass
across desktop and mobile Chromium, TypeScript passes, and the production build
passes. The route-level readiness contract test proves the public multihazard
endpoint exposes screening evidence while keeping `operationalUse` false for
unapproved or synthetic sources.

The browser suite is implemented under `tests/browser` with a dedicated
Playwright configuration and deterministic API fixtures. It covers route
navigation, keyboard focus, city switching, boundary fitting, map focus mode,
analysis-lens switching, and reduced-motion rendering. It passes in desktop and
mobile Chromium. Local Playwright packages were resolved through the corporate
registry; deployment remains public-registry-safe through the explicit
`prepare:deploy` workflow. No credential is committed here.

## Prioritized remaining work

The sequence below is the active backlog. It is ordered by maintainability
leverage and user-facing risk, not by file size alone.

1. **Complete provider operations (external release gate).** Source metadata, readiness enforcement,
   freshness-window checks, and approval records are modeled; connect real
   ingestion timestamps and human review before any live adapter is enabled.
2. **Expand browser verification (follow-up).** Add additional representative
   visual assertions after the first CI run establishes stable screenshots and
   accessibility baselines; pure model tests are not a substitute for this gate.

## Dependency direction

```text
pages/widgets/features
        ↓
shared API/query clients
        ↓
server application services and route composition
        ↓
ports ← adapters
        ↓
pure core domain
```

Rules:

1. `src/core/domain` may import types and pure utilities, never React, Hono,
   filesystem, HTTP clients, or repository implementations.
2. `src/core/ports` defines interfaces and stable contracts; adapters implement
   them.
3. `src/server/app.ts` composes dependencies and validates request boundaries;
   it should not contain business formulas or source-specific transformations.
4. React features use shared API clients and query hooks; they do not call
   `fetch` directly.
5. Synthetic fixtures live behind repositories or explicit demo adapters and
   must carry `truthStatus: synthetic_fixture`.

## Design patterns in use

- **Ports and adapters:** spatial and multihazard repositories isolate storage
  and provider changes.
- **Pure domain services:** cooling, resilience, multihazard scenario, and
  readiness calculations are deterministic functions/classes.
- **Plugin registry:** data-source and map-layer capabilities can be extended
  without modifying the application shell.
- **Composition root:** `createApiApp` is the dependency-composition boundary.
- **Schema-as-contract:** Zod schemas are the shared runtime boundary for
  external and persisted data.
- **Feature slicing:** user-facing workflows live under `src/features` and
  `src/widgets`, while pages compose them.

## Reuse rules

- Put cross-feature values in `src/shared` only when they are genuinely
  product-wide; otherwise keep them inside the owning feature.
- Reuse domain outputs rather than recomputing them in components.
- Prefer a named application service when two routes need the same orchestration
  sequence.
- Prefer a typed adapter over conditionals such as `if (provider === ...)` in
  domain code.
- Keep formatting in `src/shared/lib/format.ts`, not inside metric components.
- Keep layer descriptors and builders in registries, not in page components.

## Componentization status

The former UI/map decomposition targets are complete. Cooling chart state,
rendering, interaction, reduced-motion policy, accessibility summary, and
keyboard behavior are behind dedicated seams; map lifecycle and plugin
implementations are separated from composition; reporting and grid workflows
have pure models for derived state.

The remaining items are release gates rather than componentization work:

1. Add a browser harness before claiming route-level visual/accessibility
   regression coverage.
2. Connect live provider adapters only after provenance, licensing, freshness,
   accountable review, and failure-mode operations are supplied.

## Extensibility checklist for a new data provider

1. Define or extend a schema in `src/shared/schemas`.
2. Add a port method only if the domain genuinely needs a new capability.
3. Implement an adapter under `src/server/adapters`.
4. Add provenance, freshness, quality, and truth-status metadata.
5. Register source status in the source catalog.
6. Add deterministic fixture coverage.
7. Add readiness and failure-mode tests.
8. Expose through an application service, not direct route logic.
9. Add the UI layer only after the contract is stable.
10. Update the progress document and release gate.

## Quality gates

Every change should pass:

```text
npm test
npm run lint
npm run build
git diff --check
```

Riskier changes additionally require a focused scenario test, visual review of
the affected route, keyboard/reduced-motion review, and an explicit update to
the provenance and safety language.

## Release prerequisites (not architecture debt)

The architecture debt list is closed. These two items are external release
prerequisites and are intentionally not represented as refactor debt:

- Browser-level visual and accessibility review requires a browser harness.
  Deterministic contracts cover the local behavior until that harness is added.
- Live provider activation requires real ingestion, licensing confirmation,
  accountable human review, freshness monitoring, and operational ownership.
  The application keeps those feeds explicitly non-operational until supplied.

## Completed refactor slices

- City-scoped map evidence now loads through a cancellable reusable hook and a
  central asset catalog; the map component no longer owns five independent
  HTTP requests or hard-coded dataset paths.
- UrbanHeatMap camera fitting, viewport projection, and GeoJSON source
  synchronization now live in focused hooks. The widget remains the composition
  boundary for user-facing map interaction rather than owning every lifecycle
  concern.
- Legacy GeoMap's pure tract, sensor, report, civic-grid, cartography, and
  hotspot builders now live in `components/map/geo-map-builders.ts`. The
  component keeps compatibility exports while the builders can be tested and
  reused without mounting MapLibre or React.
- Cooling simulator KPI presentation is extracted into `CoolingKpiStrip`,
  keeping metric formatting and visual cards reusable while the dashboard owns
  simulation state and orchestration.
- Vulnerability grid filter definitions, district option derivation, column
  widths, and table-filter translation now live in
  `widgets/equity-grid/vulnerability-grid-model.ts`, leaving the grid component
  responsible for table rendering and interaction orchestration.
- Vulnerability grid search, filters, reset, result count, export, and header
  metadata now live in `VulnerabilityGridToolbar`, reducing the grid to table
  state, virtualization, and row interaction responsibilities.
- Vulnerability grid loading and empty states now use `VulnerabilityGridState`,
  making asynchronous and no-result behavior consistent and independently
  reviewable.
- Vulnerability grid headers, sortable indicators, virtualized rows, keyboard
  activation, and cell layout now live in `VulnerabilityGridTable`, leaving the
  parent at 373 lines of state and composition logic.
- Cooling simulator's neighborhood impact ledger now lives in
  `CoolingImpactLedger`, separating search, tabular formatting, and row
  selection from simulation orchestration and D3 chart state.
- Cooling simulator chart comparison controls, sorting, tier filters, and
  legends now live in `CoolingChartControls`, keeping chart semantics explicit
  and reusable independently of simulation calculations.
- Cooling simulator intervention sliders and milestone controls now live in
  `CoolingInterventionControls`, leaving the dashboard to own only state and
  simulation orchestration for those levers.
- Cooling simulator title and action controls now live in
  `CoolingDashboardHeader`; reset and export remain injected callbacks rather
  than being coupled to the presentation component.
- Vulnerability grid column semantics and formatted cells now live in
  `vulnerability-grid-columns.tsx`, reducing the grid composition component to
  roughly 225 lines of table configuration and interaction wiring.
- Cooling simulator chart title, controls, D3 canvas, and empty state now live
  in `CoolingChartPanel`, reducing the orchestration component to 178 lines.
- Legacy GeoMap browser URL restoration and live zoom/layer persistence now live
  in `useGeoMapUrlState`, separating history coordination from MapLibre setup
  and data hydration.
- Legacy GeoMap MapLibre/deck.gl construction, control registration, readiness,
  error handling, and teardown now live in `useGeoMapInstance`; the component
  has been reduced to 771 lines of composition and data behavior.
- Legacy GeoMap city cartography, tract, sensor, and report hydration now live
  in `useGeoMapDataHydration`, preserving resilient partial loading while
  reducing the component to 691 lines.
- Legacy GeoMap caller-provided GeoJSON synchronization now lives in
  `useGeoMapSourceSync`, separating reactive source updates from API hydration
  and reducing the component to 642 lines.
- Legacy GeoMap layer visibility and opacity application now lives in
  `useGeoMapLayerVisibility`, reducing the component to 549 lines and keeping
  legend semantics isolated from data loading.
- Legacy GeoMap camera prop updates and tract/map click lifecycle now live in
  `useGeoMapCameraSync` and `useGeoMapInteractions`, completing the primary
  imperative lifecycle extraction.
- GeoMap hook contracts now have deterministic tests for malformed URL state,
  default preservation, and interactive layer-plan semantics; these tests run
  without a browser or MapLibre instance.
- GeoMap deck.gl hotspot derivation and overlay synchronization now live in
  `useGeoMapHeatmap`, reducing the component to 441 lines and isolating the
  optional WebGL path from the base map lifecycle.
- GeoMap analytics loading and cancellation now live in `useGeoMapAnalytics`,
  reducing the component to 408 lines and keeping provider hydration separate
  from heatmap rendering.
- GeoMap analytics fallback and heatmap visibility decisions now have pure
  contract tests; the suite has grown to 32 deterministic tests without adding
  browser or WebGL test infrastructure.
- GeoMap legend rendering and position mapping now live in
  `GeoMapLegendOverlay`, reducing the map shell to 391 lines and keeping the
  map-control presentation boundary explicit.
- GeoMap cartographic style construction now lives in `geo-map-style.ts`;
  callers can reuse the civic style contract without importing the map shell,
  while legacy GeoMap exports remain compatible.
- UrbanHeatMap native fallback visibility synchronization now lives in
  `useUrbanMapLayerVisibility`, keeping MapLibre layer mutation separate from
  map creation and user interaction effects.
- UrbanHeatMap camera-mode changes, tract selection navigation, pin placement,
  fallback tract clicks, and official evidence hover behavior now live in
  `useUrbanMapInteractions`, leaving the map shell to compose state and view
  layers.
- UrbanHeatMap deck.gl layer construction and overlay failure fallback now live
  in `useUrbanMapDeckLayers`, keeping the plugin registry and WebGL lifecycle
  out of the JSX/map orchestration component.
- UrbanHeatMap thermal wisps, wildfire markers, and the wildfire planning
  scenario panel now live in `UrbanMapScenarioOverlays`, separating scenario
  presentation from evidence hover cards and map controls.
- UrbanHeatMap official evidence and deck.gl hover cards now live in
  `UrbanMapHoverCards`, centralizing interpretation copy and preserving the
  distinction between measured sensor evidence and planning overlays.
- UrbanHeatMap focus-mode controls, boundary-fit action, interactive legend,
  and pin-placement prompt now live in `UrbanMapControlsOverlay`, separating
  navigation chrome from map rendering and data state.
- UrbanHeatMap thermal-wisp selection is now a pure, thresholded, capped model
  with contract coverage; wildfire camera targeting is isolated in a reusable
  `useUrbanMapWildfireFocus` hook.
- UrbanHeatMap fullscreen state, Escape handling, and body-scroll restoration
  now live in `useUrbanMapFullscreen`, keeping document-level lifecycle effects
  out of the map component.
- UrbanHeatMap deck.gl attachment, load/error readiness, resize observation,
  and teardown now live in `urban-map-lifecycle.ts`, isolating imperative
  resource cleanup from the map style definition.
- UrbanHeatMap MapLibre source and layer construction now lives in
  `urban-map-style.ts`, making the authoritative/fallback cartography contract
  reusable and keeping initialization focused on lifecycle wiring.
- UrbanHeatMap MapLibre construction, orientation/attribution controls, and
  deck.gl overlay creation now live in `useUrbanMapInstance`, leaving the
  component to compose stateful hooks and presentation boundaries.
- The extracted UrbanHeatMap style factory has deterministic contract coverage
  for authoritative evidence and fallback layer/source IDs, protecting the
  plugin and visibility hooks from accidental MapLibre identifier drift.
- InteractiveMapLegend statistics and reset-affordance decisions now live in
  `interactive-map-legend-model.ts` with focused tests, separating derived
  counts from the large presentation component.
- Cooling simulator bar-chart unit conversion, viewport margins, and y-domain
  calculations now live in `cooling-chart-model.ts`; the D3 component retains
  SVG rendering and pointer interaction while the chart contract is tested
  independently.
- Cooling simulator chart tooltip presentation now lives in
  `CoolingChartTooltip`, keeping formatted neighborhood evidence and tooltip
  positioning out of the D3 drawing effect.
- MapControl bearing normalization, cardinal heading labels, and 2D/3D state
  semantics now live in `map-control-model.ts` with deterministic boundary
  tests, separating camera math from control rendering.
- MapControl MapLibre event subscriptions and normalized zoom/bearing/pitch
  state now live in `useMapCameraState`, isolating camera synchronization from
  button and compass rendering.
- The imperative MapLibre `MapOrientationControl` now lives in its own module,
  while the React `MapControl` remains declarative; compatibility exports keep
  existing consumers stable without coupling the two runtimes.
- LayerLegend defaults, immutable updates, visible-layer counts, and reset-state
  detection now live in `layer-legend-model.ts`, keeping layer-control policy
  reusable and independently testable.
- CoolingSimulatorWorkbench presets, scope-option construction, and stale-server
  result rejection now live in `cooling-simulator-workbench-model.ts`, keeping
  simulation orchestration independent from the control-panel JSX.
- Repeated layer title, source popover, visibility switch, and opacity-slider
  behavior now lives in `LayerLegendSection`, leaving `LayerLegend` focused on
  layer-specific visual keys and composition.
- Cooling intervention sliders now share `CoolingParameterSlider`, so label,
  value formatting, range semantics, and update wiring are consistent across
  canopy, roof, pavement, and cooling-center controls.
- Cooling simulation result cards, intervention breakdowns, and the heat–fire
  resilience interpretation now live in `CoolingResultSummary`; the workbench
  remains responsible for simulation state, mutation timing, and controls.
- Interactive map sensor-filter labels are now derived by the legend model from
  current counts, keeping the control’s filter contract reusable and preventing
  view-local option duplication.
- D3 cooling-chart tooltip coordinates and horizontal clamping now live in the
  chart model, making pointer math independently testable and keeping the SVG
  effect focused on rendering.
- Cooling simulator single-mode and comparison-mode bars now share the same
  tooltip-state builder and hover cleanup callbacks; the contract is covered
  by a deterministic interaction-model test, reducing duplicated D3 event
  behavior without changing rendering semantics.
- Cooling chart `ResizeObserver` lifecycle now lives in `useCoolingChartSize`,
  while tooltip state and pointer cleanup live in
  `useCoolingChartInteraction`; `D3CoolingBarChart` is now focused on D3 SVG
  rendering and composition of those seams.
- Cooling chart SVG initialization now uses the typed
  `createCoolingChartRenderContext` renderer seam for layout, gradients, scales,
  and the translated drawing group. This keeps rendering primitives reusable
  while the final bar/axis command extraction remains explicit.
- Cooling chart gridlines, y-axis formatting, benchmark annotation, x-axis
  labels, and tract-selection wiring now live in `renderCoolingChartAxes`,
  leaving the component to coordinate only mode-specific bar and label drawing.
- Cooling chart single-mode and comparison-mode bars now live in
  `renderCoolingChartBars`, including animated geometry, selection styling,
  value labels, hover overlays, and tract callbacks. The React component now
  composes the renderer context, axes, bars, tooltip, and lifecycle hooks.
- Cooling chart animation now respects the user’s reduced-motion preference via
  a pure duration policy; the zero-duration and standard-duration paths are
  covered without coupling the model tests to a browser environment.
- `src/shared/map/map-contracts.ts` now defines reusable viewport coordinates,
  orientation, focus padding, and fit options. Both `GeoMap` camera syncing and
  `UrbanHeatMap` boundary fitting consume the contract, with deterministic
  default/orientation tests.
- The same map contract now owns layer visibility defaults and opacity shape;
  GeoMap controls and UrbanHeatMap native-fallback visibility use the shared
  policy helper, with explicit-value and safe-default tests.
- Authoritative map source IDs now live in `MAP_SOURCE_IDS`; GeoMap and
  UrbanHeatMap source synchronization use the shared registry for civic,
  boundary, census, Landsat, ECOSTRESS, comparison, and fallback sources.
- Map popup anchoring now uses the shared `MapPopupAnchor` and
  `getMapPopupPosition` contract, so official-tract and deck.gl hover cards
  share the same viewport clamping behavior.
- City-boundary fitting now uses `MapFitRequest`, centralizing bounds, padding,
  max zoom, animation duration, and essential-motion intent while keeping the
  MapLibre call in the map adapter. The contract has deterministic coverage.
- Multihazard source statuses now require owner, freshness policy, quality
  checks, failure mode, and license metadata. Every catalog entry is populated,
  and tests verify that configured/missing states remain explicit rather than
  implying live connectivity.
- Multihazard readiness now composes bundle validation with source-catalog
  readiness, warning on missing or not-yet-ingested feeds and blocking malformed
  operational metadata without granting operational-use capability.
- Operational approval is now a required source record containing approval
  state, reviewer, scope, and review timestamp. Unapproved sources remain
  visible for planning but cannot be interpreted as operationally cleared.
- Source readiness now compares an ingestion timestamp with the source's
  declared freshness window and reports an explicit warning when the feed is
  older than policy. The comparison is deterministic and covered with a fixed
  timestamp test.
- Approved provider records now require an accountable reviewer and explicit
  scope in addition to a review timestamp; incomplete approval metadata blocks
  operational readiness rather than silently granting trust.
- DuckDB schema creation and seed initialization now live in
  `duckdb-spatial-bootstrap.ts`; the spatial repository remains focused on
  connection lifecycle, query orchestration, and domain mapping.
- Map-layer hover payloads, plugin context, plugin interface, thermal color
  policy, and tract elevation policy now live in
  `map-layer-plugin-contract.ts`; the registry module remains focused on
  concrete plugin registration and active-layer assembly.
- Map-layer activation and composite-layer flattening now live in the pure
  `plugin-registry-model.ts` function `buildActiveMapLayers`, with deterministic
  coverage for default visibility, explicit switches, and multi-layer plugins.
- Concrete DeckGL implementations now live in `map-layer-plugins.ts`, leaving
  `plugin-registry.ts` as a 26-line composition root for registration and layer
  activation. This makes adding a new map layer a plugin-module change rather
  than a registry rewrite.
- Reports route severity and sensor-type filtering now live in the pure
  `reports-page-model.ts` contract, preserving source ordering and avoiding
  filter logic embedded in route JSX.
- City map evidence loading now uses `fetchJsonResource` from the shared API
  client boundary; the cancellable evidence hook owns only resource
  orchestration and payload normalization, not HTTP primitives.
- Cooling chart visual-state policy now lives in pure model functions and is
  consumed by the renderer, with tests for selection precedence, hover styling,
  critical-tier emphasis, temperature-unit labels, and reduced motion.
- Cooling chart keyboard behavior now has a pure action contract and renderer
  wiring: focused bars support Enter/Space selection, arrow-key navigation, and
  Escape dismissal. The contract is covered without requiring a browser.
- Cooling chart rendering now exposes a semantic `img`/bar-chart role, a stable
  `data-testid`, and a screen-reader summary describing mode, units, count, and
  selection. This establishes a reliable browser-test target without claiming
  browser-level visual regression coverage yet.
- Vulnerability grid filter state, derived column filters, district options, and
  reset semantics now live in `use-vulnerability-grid-filters.ts` plus the grid
  model, leaving `VulnerabilityDataGrid` focused on table construction and
  virtualization.
- GeoMap controlled/uncontrolled layer-control state now lives in
  `use-geo-map-layer-controls.ts`, giving lifecycle hooks one normalized source
  of truth and keeping state synchronization out of map composition.
- LayerRegistryPanel priority ranking now lives in `layer-registry-model.ts`,
  making HVI thresholding and non-mutating ordering independently reusable and
  testable.
- Cooling dashboard CSV construction, unit-aware columns, and export filenames
  now live in `buildCoolingSimulationCsvExport`; the component retains only the
  browser download side effect and user notification.
- Repeated Landsat and ECOSTRESS evidence toggles now use
  `InteractiveLegendToggleRow`, centralizing source-tooltip and visibility
  affordance structure while preserving layer-specific data copy.
- City-boundary and ACS screening toggles now use the same row contract, so all
  primary evidence layers share one accessible switch and source-tooltip shape.
- Tree Canopy Coverage now uses the same reusable row, while its three-band
  canopy distribution remains an explicit, layer-specific legend.
- The planning-proxy header now uses the same row contract, while its thermal
  gradient, HVI threshold, opacity, and plume controls remain explicit policy
  controls.
- Planning-proxy range display, HVI filtering, opacity, and plume controls now
  live in `InteractiveThermalProxyControls`, keeping that policy surface
  reusable and separate from legend composition.
- Sensor-type filter buttons and source keys now live in
  `InteractiveSensorFilterKey`, keeping sensor taxonomy and selection visuals
  together while report and wildfire controls remain independent.
- Citizen-report counts/toggles and wildfire planning-zone controls now live in
  `InteractiveCivicObservationControls`, isolating civic-observation affordances
  from sensor and thermal evidence controls.
- Interactive legend title, counts, reset action, and collapse affordance now
  live in `InteractiveLegendHeader`, leaving persistence and data selection in
  the parent while keeping card chrome reusable.
- Legend metadata is derived by a pure model before rendering, so analytics
  availability and heat-range labeling are independently testable.
- Citizen reporting now separates coordinate resolution and schema-ready report
  or sensor payload construction into `report-submit-model.ts`; the dialog
  remains responsible for form state, mutations, and presentation.
- Citizen reporting also reuses shared location and submit-action primitives,
  so report and sensor tabs do not duplicate interaction chrome.
- Citizen-report tab presentation now lives in `ReportDialogForms`, leaving
  `ReportSubmitDialog` focused on city/tract selection, validation, mutations,
  navigation, and dialog lifecycle.
- Citizen-report form state, tract selection, pin resolution, validation, and
  mutation orchestration now live in `useReportSubmitDialog`; the dialog is a
  thin presentation/composition boundary with no direct query or mutation
  ownership.
- City IDs are validated as data identifiers rather than a closed source-code
  enum, so onboarding a city is additive and unknown evidence remains explicit.
- ECOSTRESS search extents are derived from authoritative boundary GeoJSON, so
  the download workflow does not maintain a second city-boundary dictionary.
- Emergency alerts now use `useCityAlertsQuery` with centralized polling and
  typed alert contracts.
- GeoMap hydration now uses shared API functions and `Promise.allSettled`, so a
  partial source failure does not require component-local HTTP parsing.
- Scenario Lab metric cards are extracted into the reusable `ScenarioMetric`
  component.
- UrbanHeatMap GeoJSON construction is extracted into pure, reusable builders.
- Cooling dashboard transformation, filtering, sorting, and canopy aggregation
  are extracted into `dashboard-model.ts` and covered by focused tests.
