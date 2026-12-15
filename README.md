# Urban Heat Commons

Urban Heat Commons is a fast, open, multi-city workspace for understanding heat inequity and evaluating practical cooling interventions. It combines an interactive MapLibre/deck.gl map, a virtualized equity table, a cooling simulator, and community heat/sensor reporting in one installable TypeScript application.

The project runs in three environments without changing application behavior:

- local development with the integrated Vite + Express server;
- a traditional Node deployment with the production server;
- Vercel, with the same Hono API mounted as a serverless function.

## What it does

- Explore Phoenix, New York City, and Los Angeles heat and equity indicators.
- Toggle thermal, canopy, sensor, report, and cartographic layers.
- Inspect neighborhood vulnerability, population, canopy, income, and surface-temperature metrics.
- Simulate canopy, cool-roof, pavement, and cooling-center interventions.
- Submit citizen heat reports and community sensor observations.
- Expose typed API routes backed by a swappable spatial repository.

The repository combines official boundary/tract geometry and documented Landsat/ACS evidence with deterministic demonstration data for planning scenarios. These are labeled separately in the application. It is not a live emergency-response system and should not replace official weather, fire, medical, or public-safety guidance. See [Data, methodology, and honest interpretation](./docs/data-and-methodology.md) for the evidence chain, formulas, limitations, and appropriate use.

For the scientific quality bar, validation gates, uncertainty requirements, causal-claim limits, and reproducibility standards, see [Rigor and validation roadmap](./docs/rigor-and-validation-roadmap.md).

For the repeatable onboarding contract and verification checklist for adding a
new city, see [Adding a city](./docs/adding-a-city.md).

For a judge-facing evidence matrix covering the current GENIUS Coding and
Science criteria, see [GENIUS Olympiad rubric alignment](./docs/genius-olympiad-rubric-alignment.md).
AI-assisted development is disclosed in [AI-use disclosure](./docs/ai-use-disclosure.md).

## GENIUS Olympiad judging story

The product is designed to make the project easy to understand, question, and evaluate during a short presentation. The recommended demonstration sequence is:

1. **Frame the problem** in [Methods & Impact](/methods): explain heat inequity, the evidence chain, the decision loop, and the project’s limitations.
2. **Show the evidence** in [Explorer](/explorer): select a city, identify a priority tract, inspect its heat, canopy, vulnerability, and cooling-access signals.
3. **Test a solution** in [Simulator](/simulator): change intervention assumptions and compare projected temperature, HVI, residents protected, cost, and energy effects.
4. **Defend the data** in [Equity Grid](/equity-grid): filter, sort, inspect, and export the neighborhood-level records.
5. **Close the loop** in [Reports](/reports): show community observations and sensor records as a feedback mechanism for field validation.

This maps directly to the rubric themes published by GENIUS Olympiad:

| Rubric theme | Evidence in the project |
| --- | --- |
| Presentation and organization | A guided four-step decision loop, focused route names, explainable metrics, and a dedicated Methods & Impact narrative. |
| Technical knowledge | Typed React/TypeScript frontend, Hono API, React Query, MapLibre/deck.gl, D3, Zod contracts, and documented architecture boundaries. |
| Development methodology | Pure domain simulation, ports and adapters, swappable repositories, deterministic seed data, resilient Vercel adapter, and production quality gates. |
| Research and data management | Explicit plugin registry for Landsat-9 TIRS, NAIP/LiDAR canopy, ACS/CDC equity data, community sensors, and citizen observations. |
| Analysis and critical thinking | Transparent HVI/heat/canopy comparisons, intervention tradeoffs, scenario controls, exportable records, and responsible-interpretation guidance. |
| End-product quality | Responsive adaptive navigation, virtualized data grid, resilient loading/error states, accessible controls, map stability, and progressive disclosure for overlays. |
| Novelty and environmental value | A single evidence-to-action loop that connects geospatial exposure, inequity, community validation, and intervention simulation. |

The site is a decision-support prototype. Its simulations are directional estimates and should be validated with local measurements, community expertise, and public process before implementation.

## Attribution

This project acknowledges [Urban Heat Democratization](https://github.com/aartisr/urban-heat-democratization) by [Aarti S Ravikumar](https://ai-aarti.com/) as an intellectual and methodological predecessor for urban heat, cooling-access, and equity analysis. See [ATTRIBUTION.md](./ATTRIBUTION.md) for the full attribution note and licensing context.

## Quick start

Requirements:

- Node.js `22.12.0` or newer
- npm `10+` (Bun is also usable for local development)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

The development server hosts the Vite application and forwards `/api/*` to the Hono API. The first API request initializes the local DuckDB data store. Local writes are stored under `.data/`, which is intentionally ignored by Git.

## Production build

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

Or run the complete release gate in one command:

```bash
npm run quality
```

The build output is written to `dist/`. The production Node server serves that directory and exposes the same API routes.

## Deploy to Vercel

This repository includes [`vercel.json`](./vercel.json) and [`api/[...path].ts`](./api/[...path].ts). Vercel will:

1. install dependencies with npm;
2. run `npm run build`;
3. serve the Vite output from `dist/`;
4. route `/api/*` to the Hono catch-all function;
5. serve client-side routes through the SPA fallback.

### Dashboard deployment

Import the project into Vercel and keep these settings:

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Build command | `npm run build` |
| Output directory | `dist` |
| Node.js version | `22.x` |

Vercel does not need access to the corporate registry: the repository does not
commit a private registry URL or token, and deployment uses the committed lockfile.
For local development, authenticate to the corporate registry and run
`npm run install:local`. This promotes your user-level corporate registry over
the deployment-safe project setting. Before a
Vercel deployment, run `npm run prepare:deploy`; the committed `.npmrc` and
lockfile then resolve through public npm without exposing corporate settings.

### CLI deployment

```bash
npx vercel
npx vercel --prod
```

### Persistence on Vercel

Vercel functions have ephemeral filesystems and may be recreated between invocations. The demo repository therefore falls back to an in-memory DuckDB database when a writable `.data/` directory is unavailable. Demo submissions are durable only for the lifetime of a warm function instance.

For durable production submissions, implement `SpatialRepositoryPort` with a managed database adapter and inject it into `createApiApp`. The API contract and domain services do not need to change. Suitable adapters include hosted PostgreSQL/PostGIS or another managed datastore with a serverless-safe client.

## Architecture

The codebase follows a lightweight hexagonal architecture:

```text
UI routes and widgets
        │
TanStack Router + React Query + Zustand
        │
Typed API client ───── Hono route application
                             │
              domain services + port interfaces
                             │
             DuckDB adapter / future DB adapter
```

### Frontend boundaries

- `src/pages/` — route-level composition only.
- `src/features/` — user-facing workflows such as reporting, layer control, and simulation.
- `src/widgets/` — reusable page-scale visual modules.
- `src/entities/` — domain data access and client-side entity state.
- `src/components/` — reusable UI and map primitives.
- `src/shared/` — schemas, formatting, API client, and shared UI primitives.

Routes are lazy-loaded. MapLibre and deck.gl are isolated into cacheable vendor chunks, and the map viewport is memoized to reduce avoidable WebGL work.

### Backend boundaries

- `src/server/app.ts` defines the framework-level API contract.
- `src/core/domain/` contains framework-independent calculations.
- `src/core/ports/` defines replaceable repository/plugin interfaces.
- `src/server/adapters/` contains persistence implementations.
- `src/server/plugins/` contains extensible data-source descriptors.
- `api/[...path].ts` is only a Vercel adapter; it does not duplicate API logic.

### Extension points

Add capabilities through the existing seams:

1. Add or replace a repository implementing `SpatialRepositoryPort`.
2. Inject it into `createApiApp(repository, pluginRegistry, simulator)`.
3. Add domain logic as a pure service under `src/core/domain/`.
4. Add a feature workflow under `src/features/`.
5. Add a route-level page under `src/pages/` and lazy-load it in `src/app/router.tsx`.
6. Add a map visualization through `MapLayerPluginRegistry` rather than coupling it to page components.

## API surface

All routes are under `/api`:

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness check |
| `GET` | `/cities` | List supported cities |
| `GET` | `/cities/:cityId/tracts` | Query neighborhood tracts |
| `GET` | `/cities/:cityId/analytics` | Get city summary and hotspots |
| `GET` | `/cities/:cityId/cartography` | Get cartographic features |
| `GET` | `/cities/:cityId/sensors` | List community sensors |
| `GET` | `/cities/:cityId/reports` | List citizen reports |
| `GET` | `/cities/:cityId/plugins` | List active data-source plugins |
| `POST` | `/sensors` | Create a sensor record |
| `POST` | `/reports` | Create a citizen report |
| `POST` | `/simulate` | Run a cooling intervention simulation |

Request bodies and route parameters are validated with shared Zod schemas. The browser client is generated from the Hono app type, so frontend requests stay synchronized with the server contract at compile time.

## Configuration

The application runs with sensible defaults and does not require secrets for the included demo dataset. Copy `.env.example` only when integrating an external service.

| Variable | Purpose |
| --- | --- |
| `PORT` | Local Node server port; defaults to `3000` |
| `NODE_ENV` | Set to `production` for the static production server |
| `DISABLE_HMR` | Set to `true` to disable Vite HMR/file watching |
| `GEMINI_API_KEY` | Optional integration secret for future AI-assisted workflows |
| `APP_URL` | Optional canonical deployment URL |

Never commit `.env` files or secret values.

## Quality gates

```bash
npm run lint       # strict TypeScript check
npm run build      # production bundle
git diff --check   # whitespace and patch hygiene
```

Before merging a change, verify the affected route manually and confirm that API behavior, map interactions, URL navigation, report submission, and simulator output still work. Keep domain calculations pure and add tests around them when changing formulas.

## Performance principles

- Load expensive route and visualization code only when needed.
- Keep server state in React Query and UI interaction state in Zustand.
- Centralize query keys so invalidation and prefetching remain consistent.
- Pass cancellation signals through API reads to stop stale city requests.
- Memoize expensive map boundaries and avoid rebuilding WebGL layers without changed inputs.
- Keep the domain core free of UI and framework dependencies.
- Prefer bounded, paginated, or virtualized data views as datasets grow.
- Use a serverless-safe managed persistence adapter before accepting production traffic on Vercel.
- Cache public read responses at the Vercel CDN, keep background polling off,
  and memoize deterministic warm-instance aggregates; writes remain uncached.

### Vercel compute discipline

The Vercel API path is intentionally optimized for low active CPU and low
invocation pressure. Public GET responses use short CDN caching with stale
revalidation, map data is served as cacheable static assets, alerts refresh only
while the page is foregrounded, and deterministic in-memory analytics are
invalidated only after a sensor or report write. `maxDuration` is capped at ten
seconds in `vercel.json`; no request performs satellite processing, large file
transforms, or unbounded loops at runtime. Vercel's current Fluid Compute model
charges Active CPU for code execution while external I/O is treated separately,
so this design removes repeated work instead of hiding it behind a longer
timeout.

## Contributing

Small, focused changes are preferred. Preserve public API types, keep adapters behind ports, and run the quality gates before opening a change for review. For new features, document the user workflow, data contract, persistence impact, and performance characteristics.

## License

This project is distributed under the MIT License.
