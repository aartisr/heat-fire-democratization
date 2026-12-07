# Architecture and Component Diagrams

## Purpose

This document describes the runtime architecture and component boundaries of Urban Heat Commons. The diagrams are intentionally kept in Mermaid so they can be reviewed in GitHub, rendered by documentation tooling, and updated alongside the code.

The system is a TypeScript civic geospatial application with:

- a Vite-built React client;
- TanStack Router for route composition and lazy loading;
- TanStack Query for server state and request lifecycle;
- Zustand for cross-route interaction state;
- MapLibre GL and deck.gl for map rendering;
- a Hono API shared by local Node and Vercel adapters;
- a framework-independent domain core;
- replaceable spatial repositories and data-source plugins;
- deterministic multi-city demonstration data;
- a serverless-safe in-memory repository fallback.

## Architectural principles

1. **Ports and adapters:** Domain logic does not depend on React, Hono, DuckDB, Vercel, or MapLibre.
2. **Single contracts:** Shared Zod schemas define the shape of data at runtime and TypeScript types define it at compile time.
3. **Feature ownership:** User workflows live in feature modules; page modules compose them.
4. **Explicit state ownership:** Server state, UI state, and domain state have separate owners.
5. **Progressive enhancement:** deck.gl is the preferred visualization path, with native MapLibre GeoJSON layers as a fallback.
6. **Observable user feedback:** Loading, retry, empty, error, and success states are first-class UI states.
7. **Honest data boundaries:** Demonstration data and wildfire planning scenarios are explicitly labeled and are not presented as live emergency data.
8. **Deployment portability:** Local Node and Vercel use the same Hono application and API contract.

## 1. System context diagram

This view shows the system boundary and the people, data sources, and deployment environments around it.

```mermaid
flowchart LR
    Resident["Resident / community member"]
    Planner["Planner / climate officer"]
    Researcher["Researcher / evaluator"]

    subgraph UHC["Urban Heat Commons"]
        Experience["Interactive decision workspace"]
        Evidence["Heat, equity, canopy, sensor,
        report, and wildfire scenario evidence"]
        Simulation["Cooling intervention simulation"]
    end

    Thermal["Thermal imagery
    Landsat-9 / surface temperature"]
    Canopy["Canopy observations
    NAIP / LiDAR / local inventory"]
    Equity["Equity indicators
    ACS / CDC / local demographic data"]
    Community["Community observations
    sensors and citizen reports"]
    Cartography["Civic cartography
    basemap, parks, water, corridors"]
    Deploy["Public deployment
    Vercel or Node server"]
    Managed["Future managed persistence
    PostGIS or serverless database"]

    Resident --> Experience
    Planner --> Experience
    Researcher --> Experience
    Thermal --> Evidence
    Canopy --> Evidence
    Equity --> Evidence
    Community --> Evidence
    Cartography --> Experience
    Evidence --> Experience
    Experience --> Simulation
    Simulation --> Experience
    Experience --> Deploy
    Deploy -. production adapter .-> Managed
```

## 2. Deployment and runtime architecture

The local and Vercel entry points differ only at the adapter boundary. Both invoke `createApiApp`, so routing, validation, domain behavior, and response shapes remain consistent.

```mermaid
flowchart TB
    Browser["Browser"]

    subgraph Local["Local development / traditional Node"]
        ViteDev["Vite middleware"]
        NodeServer["server.ts"]
        LocalApi["Hono API app"]
        LocalRepo["DuckDB spatial adapter
        .data/ when writable"]
        NodeServer --> ViteDev
        NodeServer --> LocalApi
        LocalApi --> LocalRepo
    end

    subgraph Vercel["Vercel deployment"]
        CDN["Vercel CDN / static assets"]
        VercelRoute["vercel.json
        /api/(.*) rewrite"]
        VercelHandler["api/index.ts
        Node request adapter"]
        VercelApi["Hono API app"]
        ServerlessRepo["MemorySpatialRepository
        serverless-safe fallback"]
        CDN --> VercelRoute
        VercelRoute --> VercelHandler
        VercelHandler --> VercelApi
        VercelApi --> ServerlessRepo
    end

    Browser -->|static client| CDN
    Browser -->|/api/*| VercelRoute
    Browser -. local .-> ViteDev
    ViteDev --> NodeServer
```

### Deployment invariants

- `api/index.ts` is an adapter, not a second API implementation.
- Relative Vercel rewrite paths are normalized into valid absolute request URLs before Hono handles them.
- API responses send `Cache-Control: no-store` headers to avoid stale city telemetry.
- The Vercel path uses the memory repository because serverless filesystems are ephemeral.
- Durable production submissions require a managed repository implementation behind `SpatialRepositoryPort`.

## 3. Frontend component architecture

```mermaid
flowchart TB
    Main["src/main.tsx"] --> App["src/App.tsx"]
    App --> Router["src/app/router.tsx"]

    Router --> Shell["RootLayout"]
    Shell --> TopBar["TopBar"]
    Shell --> RequestStatus["RequestStatus"]
    Shell --> MobileNav["MobileNavStrip"]
    Shell --> Dialog["ReportSubmitDialog"]
    Shell --> Alerts["EmergencyAlertWidget"]
    Shell --> Toast["Toast / status feedback"]

    Router --> Explorer["ExplorerPage"]
    Router --> Simulator["SimulatorPage"]
    Router --> EquityGrid["EquityGridPage"]
    Router --> Reports["ReportsPage"]
    Router --> Methods["MethodsPage"]

    Explorer --> Toolbar["CityToolbar"]
    Explorer --> MapWidget["UrbanHeatMap"]
    Explorer --> Inspector["TractInspectorPanel"]
    Explorer --> Priority["Neighborhood priority list"]

    Simulator --> Workbench["CoolingSimulatorWorkbench"]
    Workbench --> Dashboard["CoolingInterventionDashboard"]
    Workbench --> D3Chart["D3CoolingBarChart"]

    EquityGrid --> Grid["VulnerabilityDataGrid"]
    Reports --> ReportWorkflow["Reporting and sensor workflows"]

    MapWidget --> MapLegend["InteractiveMapLegend"]
    MapWidget --> LayerRegistry["MapLayerPluginRegistry"]
    MapWidget --> MapLibre["MapLibre GL"]
    MapWidget --> Deck["deck.gl MapboxOverlay"]

    Store["useAtlasStore / Zustand"] -. shared UI state .-> Toolbar
    Store -. shared UI state .-> MapWidget
    Store -. shared UI state .-> Inspector
    Store -. shared UI state .-> Grid
    Query["TanStack Query"] -. server state .-> Explorer
    Query -. server state .-> EquityGrid
    Query -. server state .-> Reports
    Query -. server state .-> Alerts
```

### Frontend ownership rules

| Boundary | Owns | Does not own |
| --- | --- | --- |
| `pages/` | Route composition and page layout | API details or domain formulas |
| `features/` | User workflows and feature-specific UI | Global route wiring or persistence implementation |
| `widgets/` | Reusable page-scale compositions | Database access or business policy |
| `entities/` | Entity queries and client entity state | Presentation-only layout |
| `components/` | Reusable primitives and map controls | Feature-specific orchestration |
| `shared/` | Schemas, API client, formatting, shared UI | City-specific workflow state |
| `core/domain/` | Pure calculations and ranking | Framework or browser APIs |

## 4. State and data-flow architecture

```mermaid
flowchart LR
    UI["React components"]
    Store["Zustand atlas store\ncity, layers, filters, selection,
    units, simulator controls"]
    Query["TanStack Query\ncache, loading, retry,
    invalidation, cancellation"]
    Client["Typed API client\nshared route contract"]
    API["Hono API"]
    Schema["Zod schemas\nparse and validate"]
    Domain["Domain services\nHVI, equity, simulation"]
    Repo["SpatialRepositoryPort"]
    Data["DuckDB or memory adapter"]

    UI -->|interaction| Store
    UI -->|query hooks| Query
    Store -->|query key inputs| Query
    Query --> Client
    Client --> API
    API --> Schema
    Schema --> Domain
    Domain --> Repo
    Repo --> Data
    Data --> Repo
    Repo --> Domain
    Domain --> API
    API --> Client
    Client --> Query
    Query --> UI
```

### State responsibilities

- **TanStack Query:** city lists, tracts, analytics, cartography, sensors, reports, plugins, alerts, cache invalidation, retries, and request cancellation.
- **Zustand:** active city, selected/hovered tract, visible map layers, layer opacity, filters, temperature unit, map mode, simulator controls, request-status messaging, and toast state.
- **React local state:** transient overlay expansion, hover cards, map screen projections, dialog visibility, and component-local interaction details.
- **Domain services:** calculated HVI, ranking, simulation results, and other values that should be reproducible from inputs.

## 5. API component and request-flow diagram

```mermaid
sequenceDiagram
    participant B as Browser
    participant Q as TanStack Query
    participant C as Shared API client
    participant A as Hono API app
    participant V as Zod validator
    participant D as Domain service
    participant R as Spatial repository port
    participant P as DuckDB / memory adapter

    B->>Q: Subscribe to city query
    Q->>C: GET /api/cities/{cityId}/tracts
    C->>A: Typed HTTP request
    A->>V: Validate city and filter query
    V-->>A: Parsed input or 400
    A->>R: listTractsByCity(cityId, filters)
    R->>P: Parameterized read
    P-->>R: Tract records
    R-->>A: Typed domain records
    A-->>C: JSON response + no-store headers
    C-->>Q: Parsed response
    Q-->>B: Loading, success, empty, or retry state

    B->>Q: Submit report or sensor
    Q->>C: POST /api/reports or /api/sensors
    C->>A: Typed JSON request
    A->>V: Validate payload
    V-->>A: Parsed input or 400
    A->>R: Verify tract/city ownership
    A->>R: Create record
    R->>P: Parameterized write
    P-->>R: Created record
    R-->>A: Created domain record
    A-->>C: 201 response
    C-->>Q: Invalidate relevant city queries
    Q-->>B: Updated map/feed and completion status
```

### API route groups

| Group | Routes | Responsibility |
| --- | --- | --- |
| Operational | `GET /health` | Liveness check for deployment and diagnostics |
| City evidence | `GET /cities`, `/tracts`, `/analytics`, `/cartography` | Spatial and summary evidence |
| Community | `GET /sensors`, `POST /sensors`, `GET /reports`, `POST /reports` | Field observations and participation |
| Modeling | `POST /simulate` | Cooling intervention calculation |
| Extensibility | `GET /plugins` | Data-source capability and provenance descriptors |
| Risk context | `GET /alerts` | Heat and wildfire planning notices |

## 6. Domain and persistence architecture

```mermaid
classDiagram
    class SpatialRepositoryPort {
        <<interface>>
        +listCities()
        +getCityById(cityId)
        +listTractsByCity(cityId, filters)
        +getTractById(tractId)
        +getCityAnalytics(cityId)
        +listSensorsByCity(cityId)
        +createSensor(input)
        +listReportsByCity(cityId)
        +createReport(input)
    }

    class DuckDBSpatialRepository {
        +parameterized reads
        +parameterized writes
        +seed deterministic data
    }

    class MemorySpatialRepository {
        +serverless-safe reads
        +serverless-safe writes
        +warm-instance lifetime
    }

    class CoolingInterventionEngine {
        +simulate(city, tracts, input)
    }

    class HeatVulnerabilityScorer {
        +score(tract)
    }

    class SpatialEquityRanker {
        +rank(tracts)
    }

    class DataSourcePluginRegistry {
        +register(plugin)
        +describeAll(cityId, repository)
    }

    class MapLayerPluginRegistry {
        +register(plugin)
        +buildActiveLayers(visibility, context)
    }

    SpatialRepositoryPort <|.. DuckDBSpatialRepository
    SpatialRepositoryPort <|.. MemorySpatialRepository
    CoolingInterventionEngine --> HeatVulnerabilityScorer
    CoolingInterventionEngine --> SpatialEquityRanker
    DataSourcePluginRegistry --> SpatialRepositoryPort
```

### Persistence strategy

```mermaid
flowchart LR
    API["Hono API"] --> Port["SpatialRepositoryPort"]
    Port --> Mode{ "Runtime environment" }
    Mode -->|local writable filesystem| Duck["DuckDBSpatialRepository\n.data/"]
    Mode -->|Vercel serverless| Memory["MemorySpatialRepository\nwarm invocation lifetime"]
    Port -. future production adapter .-> PostGIS["Managed PostgreSQL/PostGIS"]
```

The repository port is the critical seam for production hardening. Moving from demonstration storage to managed persistence should not require changing route handlers, schemas, domain services, or the frontend API client.

## 7. Map and visualization component diagram

```mermaid
flowchart TB
    Explorer["ExplorerPage"] --> Map["UrbanHeatMap"]
    Map --> Camera["MapLibre camera and basemap"]
    Map --> Native["Native GeoJSON fallback layers"]
    Map --> Overlay["deck.gl MapboxOverlay"]
    Map --> Overlays["Accessible HTML overlays"]

    Overlay --> Registry["MapLayerPluginRegistry"]
    Registry --> Thermal["ThermalPolygonLayerPlugin"]
    Registry --> HeatDensity["HeatDensityLayerPlugin"]
    Registry --> Canopy["CanopyColumnLayerPlugin"]
    Registry --> Sensors["SensorLayerPlugin"]
    Registry --> Reports["CitizenReportLayerPlugin"]
    Registry --> Wildfire["WildfireEventLayerPlugin"]
    Registry --> Cartography["Civic cartography context"]

    Overlays --> Legend["InteractiveMapLegend"]
    Overlays --> FireWatch["Wildfire Watch panel"]
    Overlays --> Vapor["CSS thermal vapor\nmax six hottest tracts"]
    Overlays --> FireMarker["Animated flame markers"]
    Overlays --> Hover["Accessible hover / focus card"]

    Thermal --> Tracts[("NeighborhoodTract[]")]
    HeatDensity --> Tracts
    Canopy --> Tracts
    Sensors --> SensorData[("SensorNode[]")]
    Reports --> ReportData[("CitizenReport[]")]
    Wildfire --> FireData[("WildfireEvent[]")]
```

### Map rendering rules

- WebGL layers are created through a registry so individual layer concerns remain isolated.
- Native MapLibre layers provide a functional fallback if deck.gl initialization or rendering fails.
- The heat vapor effect is a CSS overlay rather than a continuously re-rendered WebGL layer. It is limited to the hottest visible tracts, does not intercept pointer events, and follows map movement through requestAnimationFrame-coalesced projection updates.
- Wildfire markers are screen-projected DOM controls so they can be keyboard focused and clicked while remaining geographically anchored.
- Legend state is persisted locally and the default presentation uses progressive disclosure.

## 8. Plugin and extension architecture

```mermaid
flowchart LR
    App["Application composition"] --> DataRegistry["DataSourcePluginRegistry"]
    App --> LayerRegistry["MapLayerPluginRegistry"]

    DataRegistry --> Landsat["Landsat thermal plugin"]
    DataRegistry --> CanopyData["Canopy plugin"]
    DataRegistry --> Census["Census / equity plugin"]
    DataRegistry --> IoT["Community sensor plugin"]
    DataRegistry --> Citizen["Citizen report plugin"]

    LayerRegistry --> ThermalLayer["Thermal polygons"]
    LayerRegistry --> DensityLayer["Thermal plume density"]
    LayerRegistry --> CanopyLayer["Canopy columns"]
    LayerRegistry --> SensorLayer["Sensor points"]
    LayerRegistry --> ReportLayer["Citizen report points"]
    LayerRegistry --> WildfireLayer["Wildfire scenarios"]

    NewData["New validated data source"] -. implement port .-> DataRegistry
    NewLayer["New visualization"] -. implement plugin .-> LayerRegistry
```

### Adding a new data source

1. Define or extend a shared schema in `src/shared/schemas/heat.ts`.
2. Implement the relevant repository or data-source plugin interface.
3. Add provenance, freshness, and limitations to the plugin descriptor.
4. Expose the data through the Hono API if it is server state.
5. Add a query hook and feature-level presentation.
6. Add a map layer plugin if the data is spatial.
7. Add loading, empty, retry, and error states.
8. Run `npm run lint`, `npm run build`, and route-level manual verification.

### Adding a new map layer

1. Implement `MapLayerPlugin` in `src/features/map-layers/plugin-registry.ts` or extract a dedicated module when the layer grows.
2. Provide a stable ID, human-readable label, description, default visibility, and legend summary.
3. Consume data from the typed `MapLayerContext`.
4. Add visibility to the atlas store only if the layer needs user control.
5. Add a legend/control affordance with accessible labels.
6. Add a native fallback path when the layer is important to core usability.

## 9. Reliability and failure-state architecture

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Loading: query enabled
    Loading --> Success: valid response
    Loading --> Empty: valid zero records
    Loading --> RetryableError: timeout / transient network error
    Loading --> FatalError: invalid response / server error
    RetryableError --> Loading: retry action or policy retry
    RetryableError --> FatalError: retry budget exhausted
    FatalError --> Loading: explicit retry
    Success --> Loading: city or filter changes
    Empty --> Loading: city or filter changes
    Success --> Fallback: renderer failure
    Fallback --> Success: native map path active
```

The user-facing design mirrors this state machine. It does not treat “no records,” “still loading,” “request failed,” and “renderer fallback” as the same blank screen.

## 10. Security and data-integrity boundaries

```mermaid
flowchart LR
    Input["Browser input"] --> Schema["Zod schema validation"]
    Schema --> Ownership["City / tract ownership check"]
    Ownership --> Domain["Domain service"]
    Domain --> SQL["Parameterized repository operation"]
    SQL --> Store["DuckDB or managed store"]

    Input -. rendered as text .-> React["React escaping"]
    React -. no raw HTML injection .-> UI["User interface"]
    Secrets["Environment secrets"] -. server-only .-> API["API adapter"]
    API -. never exposed to client .-> Secrets
```

Controls include:

- runtime validation for route parameters, query parameters, and JSON bodies;
- city/tract ownership checks before accepting community writes;
- parameterized SQL operations;
- React text rendering for user-submitted content;
- no required secrets for the deterministic demonstration;
- no private registry or private repository dependency;
- explicit documentation for future managed persistence and operational controls.

## 11. Observability and operational readiness

The current application provides the following operational seams:

- `GET /api/health` for liveness checks;
- structured API error boundaries with server-side logging;
- request-status UI that communicates work in progress and retryability;
- no-store response headers for telemetry-like API data;
- deterministic seed data for reproducible diagnostics;
- a Vercel adapter isolated from domain code;
- documented production migration path from in-memory storage to managed persistence.

For a production deployment, the next operational additions should be request IDs, structured log transport, latency/error metrics, data freshness metadata, repository health checks, and alerting around upstream geospatial data pipelines.

## 12. Change-impact guide

| Change | Primary boundary | Expected regression surface |
| --- | --- | --- |
| New city | Seed data, city schema, repository | City toolbar, queries, map camera, cartography |
| New metric | Shared schema, repository, formatting | API response, grid, inspector, simulator |
| New intervention | Domain simulation engine | Simulator controls, result cards, README assumptions |
| New map layer | Map-layer plugin registry | Legend, visibility store, fallback behavior |
| New persistence provider | `SpatialRepositoryPort` adapter | Deployment configuration and data migration only |
| New API route | Hono app + shared schema | Query hook, loading/error states, README API table |
| New route/page | Router + lazy page module | Navigation, mobile navigation, bundle split |
| New alert type | Alert schema/UI/API | Progressive disclosure, accessibility, source labeling |

## 13. Validation checklist

```bash
npm run lint
npm run build
git diff --check
```

Before merging an architectural change:

- confirm the relevant port or plugin boundary is preserved;
- verify local Node and Vercel request paths use the same Hono behavior;
- check loading, retry, empty, and fatal states;
- verify keyboard focus and reduced-motion behavior;
- verify the map remains usable if deck.gl fails;
- check narrow phone, laptop, and desktop layouts;
- update this document when a boundary, dependency, or runtime path changes.
