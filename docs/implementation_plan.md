# Urban Heat Democratization Platform

An open civic geospatial platform that turns satellite thermal telemetry, tree canopy data, census equity metrics, and neighborhood-submitted heat observations into an interactive multi-city decision workspace for Phoenix, New York City, and Los Angeles.

---

### User Review & Critical Decisions

> [!IMPORTANT]
> All core scope and architectural preferences from Phase 1 are locked in below. Review the layout, multi-city modeling approach, and backend runtime plan before proceeding to implementation.

- **Confirmed City & Dataset Focus**: Multi-city US atlas covering **Phoenix**, **New York City**, and **Los Angeles**, with curated tract-level thermal, canopy, demographic, and community sensor datasets.
- **Confirmed Core Workflows**:
  1. WebGL urban heat island and tree canopy explorer (60fps MapLibre GL JS + deck.gl)
  2. Cooling intervention simulator and equity planner
  3. Virtualized neighborhood vulnerability data grid
  4. Citizen heat reporting and community sensor registry
- **Confirmed Visual Aesthetic**: Light civic cartography with high-contrast thermal layers (`#F8FAFC` neutral canvas, crisp `#FFFFFF` structural surfaces, `#E2E8F0` hairline borders, and a perceptually uniform cool-teal-to-crimson thermal ramp).
- **Confirmed Backend & Persistence**: Hono RPC API running alongside Vite/Node on port 3000, backed by an in-process DuckDB analytical store seeded with multi-city GeoJSON and neighborhood telemetry datasets.

---

### 1. Overview & Core Concept

- **What It Does**: Empowers city planners, community advocates, and residents to inspect block-by-block surface temperature disparities, correlate heat exposure with socioeconomic vulnerability and canopy deficits, simulate cooling interventions (urban forestry, cool roofs, reflective pavements, hydration centers), and log verified citizen heat reports or community IoT sensors.
- **Target Audience / Persona**: Municipal climate officers, urban forestry teams, environmental justice researchers, and neighborhood residents advocating for equitable cooling investments.
- **Key Value**: Replaces fragmented GIS exports and static PDF reports with a unified, sub-second analytical workspace where spatial layers, tabular tract rankings, live intervention math, and community observations stay synchronized.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Multi-City Geospatial Exploration**: Landing on the Explorer view displays the active city (defaulting to Phoenix) in a split workspace: a full-height WebGL MapLibre + deck.gl canvas with an interactive Shadcn layer legend overlay on the right and a compact city KPI, tract inspector, and ranked neighborhood priority rail on the left. Clicking the city switcher flies the camera smoothly between Phoenix, NYC, and LA while updating live city-wide KPIs and registered map layers.
  2. **Cooling Intervention Simulation**: Switching to the Simulator view (or opening the intervention drawer for a selected neighborhood tract) lets users adjust sliders for Tree Canopy Expansion (`+0%` to `+25%`), Cool Roof Adoption, Reflective Pavement Coverage, and Cooling Center Additions. Pure domain physics recalculate projected temperature reduction (`°C` / `°F`), Heat Vulnerability Index (HVI) drop, estimated energy savings, and equity-weighted cost per resident protected in real time.
  3. **Virtualized Vulnerability Data Grid**: Navigating to Equity Grid renders a high-density, keyboard-accessible virtualized table of census tracts with instant search, severity thresholds, multi-column sorting, and CSV export. Selecting any row highlights and zooms directly to that tract on the WebGL map.
  4. **Citizen Heat Reporting & Community Sensor Registry**: Clicking the primary top-bar action ("Report Heat") opens an accessible dialog to submit a street-level heat observation (coordinates/neighborhood, surface type, ambient distress level, notes) or register a community microclimate sensor node. Submissions validate via shared Zod schemas, persist in DuckDB, and immediately appear as interactive pins on the map and in the community feed.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Light civic cartography — crisp municipal GIS precision balanced with editorial restraint, free of ornamental dark-mode neon or cluttered telemetry tickers.
  - *Color Palette & Mood*:
    - Dominant Neutral Canvas (60%): `--background` (`#F8FAFC`) and light basemap cartography (`#F1F5F9` land, `#E2E8F0` arterial grid, `#DBEAFE` water).
    - Structural Surfaces (30%): Pure white `#FFFFFF` panels with `1px` hairline borders (`#E2E8F0`) and muted slate typography (`#0F172A` primary, `#475569` secondary, `#64748B` metadata).
    - Thermal & Action Accents (10%): Civic cobalt (`#1D4ED8`) for primary actions and active workspace states; semantic thermal scale strictly for geospatial and tabular heat encoding (`#0D9488` cool canopy, `#D97706` elevated heat, `#DC2626` severe urban heat island).
  - *Typography & Hierarchy*: `Plus Jakarta Sans` for display headings and navigation (`600`–`700`), `Public Sans` for readable UI prose and controls (`400`–`500`), and `JetBrains Mono` with `tabular-nums` for coordinates, temperatures, HVI scores, and financial projections.
  - *Component Styling & Layout*: Strict three-zone single-row top bar (`Urban Heat Commons` wordmark — 4 single-line route links `Explorer`, `Simulator`, `Equity Grid`, `Reports` — 1 primary CTA `Report Heat`). Single-elevation flat surfaces separated by `1px` borders and generous whitespace; zero static pill badges on metadata (unboxed text separated by `·`); accessible Radix/Shadcn UI primitives (`Card`, `Collapsible`, `Tabs`, `Dialog`, `Slider`, `Select`, `Switch`, `Tooltip`) with `<= 200ms` Motion transitions.

- **Interactive Feedback & Motion**:
  - Smooth GPU camera flight transitions between cities and tracts.
  - Skeleton row placeholders during initial query loads, clear empty-filter states with one-click reset, inline form validation errors, and unobtrusive completion toasts when reports or sensors are saved.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Self-Contained Civic Cartography + External Basemap Resilience**
  - *Chosen Approach*: Configure MapLibre GL JS with CartoDB Positron raster context layered over curated local GeoJSON city boundaries, arterial corridors, parks, water bodies, and native GeoJSON fallback tract/sensor layers, paired seamlessly with deck.gl WebGL thermal extrusions, canopy columns, and point layers.
  - *Why*: Guarantees reliable 60fps map rendering and zero blank-tile failures even in restricted preview sandboxes where third-party tile CDNs might be throttled.
  - *Alternatives Considered*: Relying solely on remote raster/vector tile URLs, which risks blank canvases when offline or rate-limited.

- **Decision 2: Hexagonal Core + Plugin Registry for Data & Visualization**
  - *Chosen Approach*: Isolate heat vulnerability scoring and cooling simulation formulas inside pure TypeScript domain services behind Port interfaces, while exposing a `DataSourcePlugin` registry (Landsat Thermal, Tree Canopy, Census Equity, IoT Sensors, Citizen Reports) and a `MapLayerPlugin` registry (deck.gl layer builders).
  - *Why*: Allows adding new cities, sensor networks, or WebGL visualization layers declaratively without altering core UI shells or API routing.
  - *Alternatives Considered*: Coupling SQL queries and deck.gl layer definitions directly inside React components, which creates brittle monoliths.

- **Decision 3: In-Process DuckDB Analytical Store via Hono RPC**
  - *Chosen Approach*: Run Hono routes inside the Node server on port 3000 using Hono RPC (`hc<AppType>`) for end-to-end typed client calls with TanStack Query, backed by an embedded DuckDB database seeded on startup with normalized multi-city spatial/tabular datasets.
  - *Why*: Delivers genuine OLAP aggregations (city-wide thermal percentiles, canopy gap correlations, equity filtering) with zero external database provisioning friction while preserving strict repository boundaries.
  - *Alternatives Considered*: Static JSON files (lacks real analytical SQL queries and persistent community writes) or external managed Postgres (unnecessary setup overhead given user preference for DuckDB).

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                     FRONTEND (Feature-Sliced Design + Vite)                │
│                                                                            │
│  ┌──────────────────────┐   ┌───────────────────┐   ┌───────────────────┐  │
│  │ TanStack Router      │   │ Zustand UI Store  │   │ TanStack Query    │  │
│  │ /explorer /simulator │◄──┤ city, layers,     │◄──┤ Hono RPC Client   │  │
│  │ /equity-grid /reports│   │ tractId, sliders  │   │ (hc<AppType>)     │  │
│  └──────────┬───────────┘   └─────────┬─────────┘   └─────────┬─────────┘  │
│             │                         │                       │            │
│  ┌──────────▼─────────────────────────▼───────────────────────▼─────────┐  │
│  │ Widgets & Features                                                   │  │
│  │  • WebGL Map Canvas (MapLibre + deck.gl + MapLayerPlugin Registry)   │  │
│  │  • Interactive Shadcn Map Legend Overlay (Layers, Filters, Opacity)  │  │
│  │  • Cooling Simulator (Pure Domain Physics + Equity ROI Panel)        │  │
│  │  • Virtualized Equity Grid (TanStack Table + TanStack Virtual)       │  │
│  │  • Citizen Heat Reporter & Community Sensor Registry (Radix Dialog)  │  │
│  └──────────────────────────────────┬───────────────────────────────────┘  │
└─────────────────────────────────────┼──────────────────────────────────────┘
                                      │ HTTP / JSON (Zod-Validated)
┌─────────────────────────────────────▼──────────────────────────────────────┐
│                   SHARED CONTRACT (Single Source of Truth)                 │
│     Zod Schemas: City, TractFeature, SensorNode, CitizenReport, SimInput   │
└─────────────────────────────────────┬──────────────────────────────────────┘
                                      │
┌─────────────────────────────────────▼──────────────────────────────────────┐
│                  BACKEND (Hono API + Hexagonal Domain Core)                │
│                                                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐  │
│  │ Hono Router (/api/cities, /api/tracts, /api/simulate, /api/reports,  │  │
│  │              /api/sensors, /api/plugins)                             │  │
│  └──────────────────────────┬───────────────────────────┬───────────────┘  │
│                             │                           │                  │
│  ┌──────────────────────────▼───────────┐  ┌────────────▼───────────────┐  │
│  │ Domain Core (Zero Framework Imports) │  │ DataSourcePlugin Registry  │  │
│  │  • HeatVulnerabilityScorer           │  │  • LandsatThermalPlugin    │  │
│  │  • CoolingInterventionEngine         │  │  • CanopyCoveragePlugin    │  │
│  │  • SpatialEquityRanker               │  │  • CensusDemographicsPlugin│  │
│  └──────────────────────────┬───────────┘  │  • CommunitySensorPlugin   │  │
│                             │              └────────────┬───────────────┘  │
│  ┌──────────────────────────▼───────────────────────────▼───────────────┐  │
│  │ Ports & DuckDB Adapter                                               │  │
│  │  • SpatialRepositoryPort ──► DuckDBRepositoryAdapter (OLAP + Writes) │  │
│  └──────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - **CityProfile**: `id` (`phoenix` | `nyc` | `la`), `name`, `center` (`[lng, lat]`), `zoom`, `baselineMeanTempC`, `targetCanopyPct`, `equityPriorityThreshold`.
  - **NeighborhoodTract**: `id`, `cityId`, `name`, `fipsCode`, `polygon` (GeoJSON ring coordinates), `centroid`, `landSurfaceTempC`, `ambientDeltaC`, `treeCanopyPct`, `imperviousSurfacePct`, `medianIncomeUsd`, `population`, `elderlyPct`, `heatVulnerabilityIndex` (`0–100`), `coolingCenterCount`.
  - **SensorNode**: `id`, `cityId`, `tractId`, `label`, `sensorType` (`community_iot` | `municipal_station`), `lat`, `lng`, `currentTempC`, `humidityPct`, `status` (`active` | `maintenance`), `lastReadingAt`.
  - **CitizenReport**: `id`, `cityId`, `tractId`, `neighborhood`, `lat`, `lng`, `severity` (`moderate` | `high` | `extreme`), `surfaceContext` (`asphalt` | `transit_stop` | `apartment_no_ac` | `park_deficit`), `description`, `reportedAt`.
  - **SimulationScenario**: `tractId` (or city-wide), `canopyIncreasePct`, `coolRoofAdoptionPct`, `reflectivePavementPct`, `newCoolingCenters` -> computes `projectedTempDropC`, `newHviScore`, `residentsProtected`, `estimatedCostUsd`, `annualEnergySavingsMwh`.

- **Interactive Component & State Mapping**:
  - **City Toolbar & Interactive Map Legend** -> updates `useAtlasStore` (`activeCityId`, `visibleLayerIds`, `layerOpacity`, `minHviFilter`, `sensorTypeFilter`) -> invalidates/reads TanStack Query keys `['tracts', cityId]` & `['sensors', cityId]` -> drives `MapLayerPluginRegistry` to rebuild active deck.gl layers at 60fps.
  - **Map Canvas, Priority List & Equity Grid Selection** -> clicking a polygon on MapLibre/deck.gl, a ranked neighborhood row, or a row in TanStack Table calls `selectTract(tractId)` in `useAtlasStore`, smoothly flying the map camera and opening the contextual tract metrics + quick-simulate action.
  - **Cooling Simulator Controls** -> adjusting sliders updates store simulation parameters and triggers debounced `POST /api/simulate` via Hono RPC (plus deterministic instant domain preview), rendering before/after thermal delta and equity impact breakdowns.
  - **Report Heat / Register Sensor Dialog** -> Zod-validated React form submits `POST /api/reports` or `POST /api/sensors` -> persists into DuckDB -> invalidates TanStack Query caches so new pins render immediately on the WebGL map and feed.

- **Security & Data Integrity Safeguards**:
  - All DuckDB SQL queries use parameterized prepared statements (never interpolated user strings) to prevent injection.
  - Every API route validates payloads and query parameters against shared Zod schemas before reaching domain logic or storage.
  - All community-submitted text (report descriptions, sensor labels) is rendered exclusively through standard React bindings with no raw HTML injection.
