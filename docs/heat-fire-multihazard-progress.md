# Heat–Fire Multihazard Implementation Progress

Last updated: 2026-12-07

## Execution sequence

1. Foundation and governance
2. Core multihazard engine
3. Explorer Resilience Lens
4. Scenario Lab
5. Real source adapters
6. Validation and release gate

## Status legend

- ✅ Complete
- 🟡 In progress
- ⬜ Not started
- 🔒 Blocked on external data, partner review, or authorization

## Current progress

### Foundation and governance — 🟡 In progress

- ✅ Existing attribution file credits Urban Heat Democratization and Aarti S
  Ravikumar.
- ✅ Existing method note documents the current resilience proxy and limits.
- ✅ Execution sequence added to the implementation plan.
- ✅ Added shared multihazard schemas, truth-status/provenance contracts, and
  deterministic synthetic fixtures in this first pass.
- ⬜ Add automated stale-data and source-health tests.

### Core multihazard engine — 🟡 In progress

- ✅ Existing tract graph, spectral bottleneck, access, and seeded percolation
  baseline is available in `src/core/domain/heat-fire-resilience.ts`.
- ✅ Added hazard-adjusted route cost, seeded closures, refuge-capacity
  assignment, reachable-population, unmet-demand, and confidence primitives.
- ✅ Added `POST /api/multihazard/preview` over the deterministic fixture.
- ⬜ Add a real road/sidewalk network adapter.
- ⬜ Add min-cost-flow assignment after the greedy capacity baseline is tested.

### Explorer Resilience Lens — ✅ Complete (first vertical slice)

- ✅ Added Evidence / Resilience lens switch to the Explorer.
- ✅ Added resilience brief with reachable population, refuge capacity, median
  route time, unmet demand, and confidence.
- ✅ Added explicit synthetic planning-preview labeling.
- ✅ Added a map overlay explaining the derived resilience proxy.
- ⬜ Add full independently toggled multihazard map layers.
- ⬜ Add full source freshness and truth-status badges per layer.

### Scenario Lab — ✅ Complete (synthetic first release)

- ✅ Added Simulator workspace switch for Cooling Interventions versus Scenario
  Lab.
- ✅ Added baseline/stress-test comparison.
- ✅ Added smoke, wind, fire-exposure, traffic, closure-rate, and refuge-capacity
  controls.
- ✅ Added reachable-population, unmet-demand, route-time, capacity, confidence,
  and scenario-delta outputs.
- ✅ Added explicit synthetic-planning-proxy and official-guidance warnings.
- ⬜ Connect controls to real hazard and mobility feeds.
- ⬜ Add route visualization and full map-layer synchronization.

### Real source adapters — 🟡 Adapter framework complete; live connections pending

- ✅ Added provider-neutral repository port and validated multihazard bundle
  contract.
- ✅ Added local file-backed adapter for validated city exports.
- ✅ Added source catalog for AirNow, NOAA, NIFC, mobility, and refuge inputs.
- ✅ Added `/api/cities/:cityId/multihazard/sources` source-readiness endpoint.
- ✅ Added Source Readiness panel to the Scenario Lab.
- 🔒 Connect live smoke / PM2.5 source and update policy.
- 🔒 Connect live wind forecast source and temporal alignment policy.
- 🔒 Connect fire perimeter and evacuation-status source.
- 🔒 Connect road closure and traffic source.
- 🔒 Establish refuge operating-status and capacity owner.

### Validation and release gate — 🟡 In progress

- ✅ Added bundle schema validation and readiness assessment.
- ✅ Added checks for missing mobility/refuge inputs, invalid capacity, stale
  layers, low confidence, unknown refuge status, and synthetic data.
- ✅ Added readiness API and Scenario Lab release-readiness panel.
- ✅ Operational use is explicitly disabled by the readiness contract.
- ✅ Added runnable Node test command and eleven multihazard/resilience tests.
- ✅ Added coverage for schema/readiness failures, deterministic seeds, capacity
  constraints, disruption monotonicity, bounded resilience metrics, complete
  closures, zero capacity, unavailable refuge, stale/low-confidence layers,
  and unknown refuge status.
- 🟡 Expand into a larger unit/property test suite.
- ✅ Added the first complete synthetic scenario matrix.
- ⬜ Complete accessibility and reduced-motion review.
- ⬜ Complete emergency-management/public-health/community review.
- ⬜ Complete final safety and provenance release gate.

## First-pass scope

The first implementation pass is intentionally offline and deterministic. It
will deliver the contracts and a core model that can consume synthetic wind,
smoke, fire-perimeter, mobility, traffic, and refuge data without pretending
those fixtures are live emergency information. The next pass will expose those
results through the Explorer Resilience Lens.

## Verification log

| Date | Check | Result |
| --- | --- | --- |
| 2026-12-07 | Existing TypeScript lint | Passed before first-pass changes |
| 2026-12-07 | Existing production build | Passed before first-pass changes |
| 2026-12-07 | New first-pass TypeScript lint | Passed |
| 2026-12-07 | New first-pass production build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | New first-pass changes | `git diff --check` passed |
| 2026-12-07 | Explorer Resilience Lens TypeScript lint | Passed |
| 2026-12-07 | Explorer Resilience Lens production build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | Explorer Resilience Lens changes | `git diff --check` passed |
| 2026-12-07 | Scenario Lab TypeScript lint | Passed |
| 2026-12-07 | Scenario Lab production build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | Scenario Lab changes | `git diff --check` passed |
| 2026-12-07 | Source adapter contracts and readiness endpoint lint | Passed |
| 2026-12-07 | Source adapter and readiness UI production build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | Source adapter changes | `git diff --check` passed |
| 2026-12-07 | Bundle readiness validation TypeScript lint | Passed |
| 2026-12-07 | Bundle readiness validation production build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | Bundle readiness validation changes | `git diff --check` passed |
| 2026-12-07 | Multihazard automated tests | 6 passed |
| 2026-12-07 | TypeScript lint after test integration | Passed |
| 2026-12-07 | Test integration changes | `git diff --check` passed |
| 2026-12-07 | Expanded synthetic scenario matrix | 11 passed |
| 2026-12-07 | TypeScript lint after scenario expansion | Passed |
| 2026-12-07 | Scenario expansion changes | `git diff --check` passed |

## Maintainability audit — 🟡 In progress

- ✅ Added architecture and maintainability standard.
- ✅ Moved multihazard source retrieval behind the injected
  `MultihazardRepositoryPort`.
- ✅ Added file-backed adapter substitution without changing route or domain
  contracts.
- ✅ Removed direct component-level `fetch` calls from emergency alerts and map
  hydration; both now use shared API/query contracts.
- ✅ Extracted reusable Scenario Lab metric presentation into
  `ScenarioMetric`.
- ✅ Extracted UrbanHeatMap GeoJSON builders and cooling-dashboard view-model
  logic into focused reusable modules.
- ✅ Documented dependency direction, design patterns, reuse rules, quality
  gates, and known debt.
- 🟡 Decompose remaining large map/dashboard JSX and shared map lifecycle.
- ⬜ Expand shared component and accessibility test coverage.

## Maintainability verification

| Date | Check | Result |
| --- | --- | --- |
| 2026-12-07 | Architecture refactor tests | 14 passed, including dashboard view-model coverage |
| 2026-12-07 | Architecture refactor lint | Passed |
| 2026-12-07 | Architecture refactor build | Passed; existing Node/Vite version warning remains |
| 2026-12-07 | Architecture refactor changes | `git diff --check` passed |
