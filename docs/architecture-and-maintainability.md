# Architecture and Maintainability Standard

## Current assessment

The repository has the right broad shape: domain calculations are mostly pure,
ports exist for repositories and data plugins, shared Zod schemas define API
contracts, and feature folders separate user workflows. The highest-value
maintainability risk was direct ownership of multihazard fixtures and source
status logic by the HTTP route layer. That coupling is now behind the injected
`MultihazardRepositoryPort`.

The repository is not yet “finished” as a production platform. Large legacy
components remain and live provider adapters are intentionally not connected.
This document defines the standard for continuing the refactor without
rewriting stable behavior unnecessarily.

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

## Componentization targets

The next refactor targets are the largest files, in this order:

1. `UrbanHeatMap.tsx`: split map lifecycle, data sources, overlays, legends,
   and interaction handlers.
2. `GeoMap.tsx`: share map primitives with `UrbanHeatMap` instead of retaining
   parallel map implementations.
3. `CoolingInterventionDashboard.tsx`: extract metric cards, chart model, and
   table model. The chart/table model extraction is complete; JSX decomposition
   remains.
4. `VulnerabilityDataGrid.tsx`: extract column definitions, export logic, and
   filter state.
5. `ReportSubmitDialog.tsx`: extract form schema/view-model from presentation.

Each extraction should preserve the public component props and add focused tests
before changing behavior.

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

## Known debt

- Several legacy UI/map files exceed 400 lines and still need deeper
  decomposition.
- `GeoMap` and `UrbanHeatMap` contain overlapping map concerns.
- Legacy direct `fetch` calls have been removed from the application components;
  map hydration and emergency alerts now use the shared API client/query layer.
- Live multihazard providers need accountable owners, freshness policies, and
  operational review before connection.
- The current test command is focused on multihazard behavior; broader domain,
  component, and accessibility coverage is still needed.
- Vercel read paths use CDN caching, foreground-only alert polling, and
  invalidated warm-instance analytics memoization to keep Active CPU bounded.
- TypeScript does not depend on Vite's ambient `vite/client` type registration;
  the only Vite-specific asset import is covered by the local
  `src/asset-modules.d.ts` contract, which keeps serverless typechecks robust
  when the build environment installs dependencies differently.

## Completed refactor slices

- City-scoped map evidence now loads through a cancellable reusable hook and a
  central asset catalog; the map component no longer owns five independent
  HTTP requests or hard-coded dataset paths.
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
