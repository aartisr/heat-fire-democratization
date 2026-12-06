# Technical Audit & Prioritized Remediation Plan

This plan consolidates the findings from a full source-level audit of `urban-heat-democratization` (`core/`, `api/`, `web/`, `src/`, `data/`, `tests/`, and `docs/`). Every item below traces directly to observed file paths, symbols, line numbers, and measured spatial/numerical properties in the repository.

---

## Priority Matrix Summary

| Priority | ID | Domain | Summary |
| --- | --- | --- | --- |
| Critical | C-1 | Geospatial Data | Replace Lake Tahoe geometry in `data/boston_boundary.geojson` (`osm_id: 396497`) |
| Critical | C-2 | API Routing & Execution | Resolve `/api/v1/runs` and `/api/v1/cities/{city_id}` router shadowing and connect or truthfully label queued run jobs |
| Critical | C-3 | Algorithmic Scalability | Eliminate $O(N \cdot \text{budget\_usd})$ memory explosion in `core/city_strategies.py` |
| Critical | C-4 | Evidence Integrity | Quarantine or replace mocked widgets in `UpgradeToTen.tsx` (`GrantPdfGenerator`, `GisApiPlayground`, etc.) |
| High | H-1 | Boston Bundle & Map UI | Reconcile conflicting Boston GeoJSONs, clip out-of-bounds cells, and fix `city-heat-map.tsx` color-stop clamping |
| High | H-2 | Thermal Layer Provenance | Reclassify synthetic `landsat_lst.npy` / `ecostress_lst.npy` away from `"truthStatus": "observed"` |
| High | H-3 | Cost & Impact Calibration | Fix `$50/tree` distorted unit cost, `"verified_unit_cost"` labeling, and uncalibrated `alpha = 3.25` `°C` claims |
| High | H-4 | API Security | Confine `_verify_city_path` against arbitrary path traversal |
| Medium | M-1 | Geospatial & Graph Math | Fix `EPSG:4326` aspect distortion, hardcoded Boston boundary in `pipeline.py`, `spectral_filter.py` damping, and `osm_pipeline.py` |
| Medium | M-2 | Dead Code & Broken Links | Wire or remove orphaned `api/` modules and fix broken `BOSTON_PILOT_READINESS.md` link |
| Low | L-1 | Docs & Monolith Hygiene | Reconcile aspirational `docs/project/` specs, decompose `api/main.py` (3,576 L) & `city-heat-map.tsx` (3,792 L) |

---

## Critical Priority

### C-1. Replace Wrong Geographic Boundary in `data/boston_boundary.geojson`
- **Locations:**
  - `data/boston_boundary.geojson` (`osm_id: 396497`, bbox `[-119.90442, 38.93077, -119.90055, 38.93342]`)
  - `core/cities.py:35-38` (`boundary_candidates` for `"boston"`)
- **Root Cause:** `data/boston_boundary.geojson` actually contains a small Lake Tahoe, CA/NV polygon (`lon ≈ -119.90°`, `lat ≈ 38.93°`). It remains registered as fallback #2 in `core/cities.py:37`. If `boston_boundary_precise.geojson` is missing or bypassed, Boston boundary resolution silently lands in California/Nevada.
- **Remediation:**
  1. Replace `data/boston_boundary.geojson` with a simplified municipal boundary derived directly from `data/boston_boundary_precise.geojson` (preserving `lon ∈ [-71.20, -70.92]`, `lat ∈ [42.22, 42.40]`), or remove `data/boston_boundary.geojson` from `core/cities.py:37` and delete the erroneous fixture.
  2. Add a geographic sanity assertion in `tests/test_city_map_geography.py` verifying that every candidate file in `core/cities.py` for `"boston"` has bounding boxes within Massachusetts (`lat ∈ [42.0, 42.6]`, `lon ∈ [-71.5, -70.7]`).

### C-2. Fix FastAPI Router Shadowing & Disconnected Run Execution Pipeline
- **Locations:**
  - `api/main.py:2865-2867` (mounts `create_cities_router` and `create_runs_refactored_router`)
  - `api/main.py:2953` (`@app.get("/api/v1/cities/{city_id}")`) and `api/main.py:3529-3542` (`create_runs_router` legacy mount)
  - `api/routers/runs_refactored.py:57-179`
  - `api/main.py:2758-2821` (`_process_run_execution_job`) vs `core/pipeline.py` (`run_pipeline`)
- **Root Cause:** FastAPI matches routes in registration order. Mounting `create_cities_router` and `create_runs_refactored_router` at lines 2866–2867 completely shadows the legacy routes defined later at lines 2953 and 3529. Specifically, `POST /api/v1/runs` hits `runs_refactored.py:129-157`, which expects client-generated `id`/`createdAt`/`updatedAt` and never calls `_enqueue_run_execution_job`, breaking frontend run creation (`web/src/lib/api.ts:queueRun()`). Furthermore, `_process_run_execution_job` (`api/main.py:2758-2821`) only sleeps (`0.15s + 0.12s`) and writes synthetic placeholder filenames (`*-queue-execution-report.json`) rather than calling `core/pipeline.py:run_pipeline`.
- **Remediation:**
  1. Remove either the shadowed legacy handlers (`api/main.py:2953`, `3529-3542`) or the premature refactored router mounts (`api/main.py:2866-2867`), unifying onto a single tested service-backed `/api/v1/runs` and `/api/v1/cities/{city_id}` contract that preserves server-generated IDs, timestamps, RBAC checks, and queue enqueuing.
  2. Wire `_process_run_execution_job` to invoke `core.pipeline.run_pipeline` on a bounded city raster/grid (or, where serverless timeouts forbid full raster runs, explicitly rename the job status/logs to `"config_validation"` rather than claiming `"Worker-backed pipeline finished and persisted execution artifacts"`).
  3. Add integration tests using `fastapi.testclient.TestClient` exercising `POST /api/v1/runs` with minimal payload `{cityId, scenario}` and verifying HTTP 200/201, queue job ID creation, and real persisted output generation.

### C-3. Eliminate Dollar-Granularity 2D Knapsack Memory Explosion
- **Locations:**
  - `core/city_strategies.py:169-220` (`_optimized_verified_actions`)
- **Root Cause:** Lines 197–198 allocate `dp` and `keep` as Python 2D lists of shape `(len(entries) + 1) × (budget_usd + 1)` at `$1` resolution. For `count = 10` interventions and a `$5,000,000` budget, this allocates `>110 million` Python list slots (~1–3 GB RAM) and executes ~50 million pure-Python loop iterations per request—capable of crashing serverless workers with OOM or timeouts.
- **Remediation:**
  1. Divide all item costs and `budget_usd` by their greatest common divisor (`math.gcd(*costs, budget_usd)`) or quantize capacity to a bounded step (e.g., `step = max(1, budget_usd // 10_000)` or `$100` increments) with exact branch-and-bound / meet-in-the-middle for small `count <= 20` (at `count <= 20`, exact subset enumeration takes at most $2^{10} = 1,024$ states vs $50,000,000$).
  2. Add unit and performance tests in `tests/` asserting `_optimized_verified_actions(10_000_000, ...)` completes in `< 50 ms` and `< 5 MB` memory.

### C-4. Quarantine or Replace 100% Mocked Widgets Violating the Evidence Protocol
- **Locations:**
  - `web/src/routes/solution-suite.tsx` -> `web/src/components/UpgradeToTen.tsx:30-41`
  - `web/src/components/GrantPdfGenerator.tsx:46-99`
  - `web/src/components/GisApiPlayground.tsx:16-112`
  - Companion mocked components: `OsmPlayground.tsx`, `SensorValidationBench.tsx`, `SpectralGraphFilter.tsx`, `MultilingualLocalization.tsx`, `PullRequestSuite.tsx`
- **Root Cause:** While `docs/IMPACT_EVIDENCE_PROTOCOL.md` and `docs/IMPLEMENTATION_STATUS.md` prohibit uncalibrated cooling/health predictions and fake certainty, `UpgradeToTen.tsx` renders 7 purely client-simulated components using `setTimeout` and `Math.random()`. Notably:
  - `GrantPdfGenerator.tsx:47-50` fabricates `estimatedCoolingC`, `avoidedAnnualHealthCosts = estimatedCost * 0.42`, and generates grant briefs with ungrounded `SVI` and temperature deltas.
  - `GisApiPlayground.tsx:19-37` displays hardcoded sample payloads for nonexistent endpoints (`/api/v1/gis/thermal-layers`, `/api/v1/gis/wms`, `/api/v1/gis/census-equity`, `/api/v1/gis/laplacian-spectrum`) and contains a malformed CRS URN (`"urn:ogc:def:crt:OGC:1.3:CRS84"` instead of `crs`).
- **Remediation:**
  1. Remove `/solution-suite` from production navigation or gate `UpgradeToTen.tsx` behind an explicit `"Simulation / UI Prototype Only — Not Connected to Real Pipeline Outputs"` banner while stripping fabricated `"Certified Ready for Grant Submission"` and health-savings ROI claims.
  2. Replace `GisApiPlayground.tsx` URLs with real implemented endpoints (`/api/v1/cities/{id}/map`, `/api/v1/artifacts/{id}`) and fix `"urn:ogc:def:crs:OGC:1.3:CRS84"`.
  3. Wire `SensorValidationBench.tsx` and `SpectralGraphFilter.tsx` to real backend computations (e.g., `core/spectral_filter.py` and a wired `api/routers/sensor_validation.py`) or remove them.

---

## High Priority

### H-1. Reconcile Boston GeoJSON Layers, Fix Boundary Leakage, and Unclamp Color Ramps
- **Locations:**
  - `data/boston_research_cooling_access_cells.geojson` (323 cells; only **127/323 [39.3%]** centroids inside `boston_boundary_precise.geojson`; 6 discrete score bins `{0,20,40,60,80,100}`; missing `lst`, `ndvi`, `SVI`)
  - `data/boston_research_cheeger_bottleneck.geojson` (36 cells; **19/36 [52.8%]** inside Boston; `SVI=0.0`; **32/36 [88.9%]** conflict with `cooling_access_cells`)
  - `data/boston_research_low_cooling_access_zones.geojson` (186 cells; **74/186 [39.8%]** inside Boston; uniform `SVI=0.0`, `cooling_access_score=0.0`, `street_intervention_signal=100.0`; **173/186 [93.0%]** conflict with `cooling_access_cells`)
  - `data/cheeger_bottleneck.geojson` (427/428 inside) and `data/low_cooling_access_zones.geojson` (1060/1086 inside) — currently unreferenced by `core/city_experience.py:124-136`
  - `api/main.py:1416` (`_boston_mitigation_lab_baseline` still reads `boston_research_low_cooling_access_zones.geojson`)
  - `core/city_experience.py:237-274` (`boston-research` and `boston-classroom` serve identical GeoJSON artifacts)
  - `web/src/components/city-heat-map.tsx:2511-2520` (color interpolation stops `[0, 5, 10, 20, 35]`)
- **Root Cause:**
  1. `core/city_maps.py:606, 67` computes `cooling_access = 100.0 - float(raw_score)` on `boston_research_cooling_access_cells.geojson`, producing values `[0, 20, 40, 60, 80, 100]`. However, `city-heat-map.tsx:2515-2520` clamps its fill-color ramp at `35 -> "#075985"`, rendering **220 of 323 cells (68.1%)** with identical dark blue fill and hiding high-constraint variation.
  2. The `boston_research_*` files were generated from an unclipped rectangular study grid and older thresholds that directly contradict each other (e.g., cells scored `100` in `cooling_access_cells` appear as `0.0` in `low_cooling_access_zones`) and emit sentinel `SVI = 0.0`.
- **Remediation:**
  1. Re-export Boston's bottleneck and cooling-access GeoJSONs from a single deterministic `core/pipeline.py` execution clipped strictly to `data/boston_boundary_precise.geojson`, embedding actual continuous `priority`, `cooling_access`, `lst`, `ndvi`, and documented provenance metadata (or switch `CITY_ARTIFACTS["boston"]` and `_boston_mitigation_lab_baseline` to consistent clipped exports).
  2. Update `web/src/components/city-heat-map.tsx:2515-2520` `cooling-fill` paint stops to span `[0, 20, 40, 60, 80, 100]` matching the post-inversion `cooling_access` domain.
  3. Either differentiate `boston-classroom` in `core/city_experience.py:256-273` with simplified classroom overlays or explicitly document that `boston-research` and `boston-classroom` share spatial overlays and differ only in guide/workbook framing.

### H-2. Reclassify Synthetic Thermal `.npy` Arrays Away from `"truthStatus": "observed"`
- **Locations:**
  - `core/city_maps.py:783-797` (`"truthStatus": "observed"` for `landsat` and `ecostress`)
  - `core/city_maps.py:16-18` (`_THERMAL_GRID_BOUNDS = (-71.1912, 42.2279, -70.9860, 42.3969)`)
  - `data/thermal/landsat_lst.npy`, `data/thermal/ecostress_lst.npy`, `data/metadata/thermal_sources.json`
- **Root Cause:** Quantitative inspection shows `landsat_lst.npy` and `ecostress_lst.npy` are both `32 × 32` synthetic Gaussian fields (`r = 0.9701`, both peaking at cell `(8, 19)` and hitting minimum at `(6, 23)`), with only **410/1,024 (40.0%)** cell centers inside `boston_boundary_precise.geojson`. Labeling them `"truthStatus": "observed"` misrepresents synthetic test matrices as empirical NASA/USGS measurements.
- **Remediation:**
  1. Change `"truthStatus"` in `core/city_maps.py:786` to `"synthetic_fixture"` (or `"derived_study_artifact"`) until genuine georeferenced GeoTIFFs (`Landsat Collection 2 ST` / `ECOSTRESS L2 LSTE`) are ingested.
  2. Mask grid cells outside `boston_boundary_precise.geojson` (or explicitly render the rectangular study bounds as a separate "Study Grid Bounding Box" to prevent ocean/suburb spillover from skewing Boston statistics).

### H-3. Correct Distorted Seed Unit Costs and Uncalibrated `°C` Proxies
- **Locations:**
  - `data/intervention_unit_costs.json:14-19` (`street-trees` stored as `$50/tree` despite citing a `$200/tree` grant)
  - `api/main.py:842` (stamps every override in `intervention_unit_costs.json` as `merged["costStatus"] = "verified_unit_cost"`)
  - `web/src/routes/scenarios.tsx:269-270` (`const alpha = 3.25; const totalImpactC = structuralGain * alpha * totalImpactWeight;`)
  - `core/city_strategies.py:469-509` (`heat_reduction_proxy_c`)
  - `web/src/features/scenario-map-comparison/engine/planning-priority.ts:17-43`
- **Root Cause:**
  1. `intervention_unit_costs.json:19` intentionally divided `$200/tree` by 4 (`$50/tree`) to exercise the knapsack code, while `api/main.py:842` labels DIY blog and newspaper anchors (`thespruce.com`, `homesandgardens.com`, `nypost.com`) as `"verified_unit_cost"`.
  2. `scenarios.tsx:269-270` uses an arbitrary `alpha = 3.25` multiplier to report `°C` intervals, and `planning-priority.ts` attenuates every cell uniformly by budget intensity without mapping interventions to canopy, albedo, or bottleneck edges.
- **Remediation:**
  1. Restore `street-trees` in `data/intervention_unit_costs.json:14` to `$200/tree` (or actual municipal DPW procurement rates) and rename `"verified_unit_cost"` to `"seed_public_estimate"` until sourced from municipal procurement records.
  2. Display `heat_reduction_proxy_c` and `totalImpactC` strictly as dimensionless **Priority Reduction Index (`0–100`)** values unless calibrated against an empirical counterfactual dataset passing `GET /api/v1/mitigation-lab/calibration-gate`.

### H-4. Confine `_verify_city_path` Against Arbitrary Path Traversal
- **Locations:**
  - `api/main.py:1791-1800` (`_verify_city_path`) and callers at `api/main.py:3333-3344`
- **Root Cause:** `_verify_city_path` expands `~` and accepts arbitrary absolute paths without verifying `candidate.resolve().is_relative_to(allowed_root)`. An editor-role caller can probe arbitrary filesystem path existence or point city artifact fields outside `_repo_root()` / `_runtime_data_path("uploads")`.
- **Remediation:**
  1. Reject `expanduser()` and require `resolved.is_relative_to(_repo_root().resolve()) or resolved.is_relative_to(_runtime_data_path("uploads").resolve())`, raising `HTTPException(status_code=400)` on violation.
  2. Add unit tests covering `../` traversal and absolute system paths like `/etc/passwd`.

---

## Medium Priority

### M-1. Remediate Geospatial & Graph-Theoretic Defects in `core/`
- **Locations:**
  - `core/graph.py:14-56` (`build_weighted_grid`)
  - `core/pipeline.py:78-103` (`_cut_boundary_mask`, `dilation=2`) and `599` (hardcoded `"data/boston_boundary_precise.geojson"`)
  - `core/spectral_filter.py:12-38` (`compute_component_aware_laplacian`)
  - `core/osm_pipeline.py:11-76` (`build_osm_urban_heat_graph`)
- **Root Cause & Remediation:**
  1. **Anisotropic `EPSG:4326` grid spacing (`core/graph.py:37-54`):** Computing `np.gradient` and `np.hypot(dr, dc)` directly in pixel/degree units introduces ~35% N–S vs E–W metric distortion at Boston's latitude (`42.31°N`). Pass `pixel_size_xy: tuple[float, float]` in meters (from projected `EPSG:26986` or $\cos(\phi)$ scaling) into `np.gradient(..., dx, dy)` and edge lengths.
  2. **Hardcoded Boston boundary & 5×5 cut dilation (`core/pipeline.py:78, 599`):** Parameterize `boundary_path` in `run_pipeline(...)` via `core.cities.resolve_boundary_path(city, boundary_path)` instead of hardcoding `"data/boston_boundary_precise.geojson"`, and make `dilation` configurable (`dilation=0` or `1` by default) to avoid inflating thin bottleneck cuts into 5×5-pixel blocks.
  3. **Trivial diagonal shift (`core/spectral_filter.py:36`):** Adding `(island_damping * 1e-4) * sparse.eye(n)` shifts every eigenvalue uniformly without creating inter-component couplings, leaving disconnected harbor islands mathematically isolated. Replace with explicit ferry/bridge virtual edges weighted by distance/transit conductance between nearest boundary nodes of separate components.
  4. **Stubbed OSM extractor (`core/osm_pipeline.py:26-33`):** Fix the `np.random.defaultrng` typo (`default_rng`), honor the `bbox` parameter instead of hardcoding `42.3601, -71.0589`, and integrate real Overpass API fetching (or remove/mark the module explicitly as a synthetic generator).

### M-2. Wire or Remove Orphaned Modules & Fix Broken Links
- **Locations:**
  - Unmounted/unused backend modules: `api/routers/sensor_validation.py`, `api/error_handling.py` (imported at `api/main.py:27-31` but never attached via `app.add_middleware`), `api/health_monitoring.py`, `api/robustness.py`, `api/services/experience.py`, `api/services/scenario.py`
  - Broken link: `web/src/components/boston-pilot-readiness.tsx:21` -> `.../docs/BOSTON_PILOT_READINESS.md` (file does not exist)
  - Disjoint frontend showcase: root `src/` (`src/data/evaluationData.ts`) vs deployed `web/`
- **Remediation:**
  1. Either create `docs/BOSTON_PILOT_READINESS.md` documenting the three readiness gates shown in `boston-pilot-readiness.tsx` (Local steward, Ground truth, Equity review) or update line 21 to point to `docs/IMPACT_EVIDENCE_PROTOCOL.md`.
  2. Decide whether `sensor_validation.py` and `error_handling.py` are active architecture; mount or delete dead files so static analysis and security audits accurately reflect live attack surface.
  3. Clarify in root `README.md` / `package.json` the role of root `src/` vs `web/` (or retire duplicate showcase data in `src/data/evaluationData.ts`).

---

## Low Priority

### L-1. Reconcile Documentation Claims & Decompose Oversized Entrypoints
- **Locations:**
  - `docs/project/*`, `docs/API.md`, `docs/ARCHITECTURE.md`, `docs/PRODUCTION_BLUEPRINT.md` vs `api/main.py` (3,576 lines) and `web/src/components/city-heat-map.tsx` (3,792 lines)
  - `docs/archive/*` (historical completion/score claims contradicted by `docs/archive/phase5_results.json`)
- **Remediation:**
  1. Add a top-of-file status banner to aspirational design docs (`docs/ARCHITECTURE.md`, `docs/PRODUCTION_BLUEPRINT.md`, `docs/project/*`) distinguishing implemented SQLite/file-backed endpoints from unbuilt PostGIS/Celery/Stripe/pagination targets, while keeping `docs/IMPLEMENTATION_STATUS.md` as the single source of truth.
  2. Progressively extract route groups from `api/main.py` (artifacts, scenarios, mitigation lab, live thermal) into `api/routers/*` and decompose `city-heat-map.tsx` into MapLibre source builders, layer control panels, and provenance drawers.
  3. Run `python3 scripts/check_docs_links.py` in CI after documentation edits to catch broken relative or GitHub links automatically.

---

## Suggested Execution Order

1. **Sprint 1 (Data & API Correctness):** `C-1`, `C-2`, `C-3`, `H-4` — ensures Boston geometry is geographically valid, `/api/v1/runs` works end-to-end without shadowing or OOMs, and file paths are confined.
2. **Sprint 2 (Spatial Layer & Visual Honesty):** `H-1`, `H-2`, `H-3`, `C-4` — aligns all Boston GeoJSONs, unclamps the cooling-access color ramp, fixes `"truthStatus"` on `.npy` fixtures, and gates/replaces mocked UI widgets.
3. **Sprint 3 (Scientific Engine & Repo Hygiene):** `M-1`, `M-2`, `L-1` — introduces metric CRS handling in `core/graph.py`, parameterizes `core/pipeline.py` for multi-city onboarding, cleans up dead modules/links, and modularizes monolith files.
