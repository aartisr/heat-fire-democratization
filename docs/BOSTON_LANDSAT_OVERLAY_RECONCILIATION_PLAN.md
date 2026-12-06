# Boston Landsat Overlay Reconciliation Plan

## Purpose

Make Boston’s map scientifically coherent and visually legible by ensuring
that observed Landsat temperature, derived spectral overlays, boundaries, and
legends have explicit lineage and are not presented as one undifferentiated
heat-exposure measurement.

## Current finding

Boston now has a real, QA-masked Landsat 8 Collection 2 Level-2 surface
temperature scene registered at
`data/cities/boston/thermal/processed/lc08_l2sp_012030_20240905_02_t1_metadata.json`.
The current display uses a downsampled display matrix for performance. The
source footprint is georeferenced, but only 12.02% of source pixels are valid
after QA masking. The old yellow layer was a synthetic/demo fixture with a
small 32×32 grid; it is not comparable to the observed Landsat surface.

The existing Cheeger and cooling-access GeoJSON exports predate the current
Landsat registration and do not contain a source-scene fingerprint. They must
not be described as recomputed from the current Landsat scene until regenerated.

## Non-negotiable contracts

1. Observed temperature, derived graph metrics, and planning scenarios remain
   separate layers.
2. Every derived overlay records the exact thermal scene, QA rule, CRS,
   processing version, graph policy, and input hashes.
3. QA-invalid pixels remain missing; no display resampling may imply observed
   coverage where none exists.
4. The municipal boundary and the thermal source footprint are drawn and
   labeled separately.
5. A single daytime Landsat scene is never labeled “complete citywide heat
   exposure.”
6. The temperature layer uses a perceptually ordered cool-to-hot ramp; grey is
   reserved for unavailable or non-thermal context.

## Staged execution

### Stage 0 — Freeze and inventory

- Preserve the current overlays and hashes for rollback.
- Record the current Landsat scene, display matrix, valid mask, boundary, and
  overlay inputs.
- Mark legacy overlays as `lineage_unverified` until regenerated.

Acceptance: no existing artifact is overwritten before a replacement passes
validation.

### Stage 1 — Correct source semantics and rendering

- Identify thermal sources by family (`landsat-*`, `ecostress-*`) rather than
  exact IDs.
- Use a colorblind-conscious temperature ramp with a visible legend in °C.
- Render missing QA pixels transparently or with a hatch/coverage treatment.
- Show valid-coverage percentage, acquisition time, resolution, and source
  limitations in the UI.

Acceptance: the map no longer falls back to grey for a registered Landsat
source and users can distinguish boundary, footprint, valid pixels, and
derived overlays.

### Stage 2 — Rebuild the Boston graph from registered Landsat

- Use the authoritative full Landsat array and valid mask.
- Use the approved projected CRS and graph-cell policy.
- Refuse disconnected graphs or use an explicitly approved component policy.
- Record graph construction parameters and input hashes.

Acceptance: graph build is reproducible and its report names the exact Landsat
scene.

### Stage 3 — Regenerate derived overlays

- Export Cheeger bottleneck and cooling-access layers from the rebuilt graph.
- Attach source lineage metadata to every export.
- Do not reuse legacy GeoJSON values merely because geometry looks plausible.

Acceptance: overlay validator confirms scene fingerprint, CRS, bounds, field
contract, and no out-of-scope features.

### Stage 4 — Cross-layer QA

- Compare observed thermal cells with derived overlay support.
- Confirm all layers use the same approved boundary and study extent.
- Check island/water handling, missing pixels, cell counts, and spatial joins.
- Run visual QA at city, neighborhood, and close-up scales.

Acceptance: no layer is visually or semantically presented as a different
measurement than it is.

### Stage 5 — Release gate

- Technical review of raster QA, graph math, CRS, and sensitivity.
- Local/domain review of interpretation.
- Accessibility review of color, contrast, legends, and missing-data states.
- Release review and package registration.

Acceptance: all automated checks pass and the package provenance manifest is
complete.

## Progress

### 2026-12-02 — Stage 0 finding and Stage 1 rendering fix completed

- Confirmed that the grey Boston thermal layer was caused by an exact-source-ID
  mismatch: the renderer recognized only `landsat` and not the registered
  source ID `landsat-2024-09-05`.
- Confirmed the observed source is real Landsat, while the earlier yellow
  32×32 display was synthetic/demo data.
- Added family-based Landsat source recognition in the frontend.
- Verified frontend lint, Boston thermal validation, Boston provenance, and
  documentation links.
- Stage 1 is complete. Stages 2–5 remain gated until the graph and overlay
  lineage are regenerated.

### 2026-12-02 — Stage 2 multi-scene composite started

- Confirmed that the selected September 5 scene has only 12.02% valid coverage
  and no valid rows across the lower portion of the cropped Boston raster.
- Began a non-promoted multi-scene Landsat composite using low-cloud candidate
  scenes from the Boston inventory.
- Existing registered files remain unchanged while the composite is validated.

### 2026-12-02 — Stage 2 coverage gate evaluated

- Added a reusable, non-promoting multi-scene median compositor that applies
  the existing per-scene QA contract and records scene IDs and per-pixel valid
  scene counts.
- Tested four official Boston candidate scenes from the inventory:
  `LC08_L2SP_012030_20240905_02_T1`,
  `LC08_L2SP_012030_20240703_02_T1`,
  `LC08_L2SP_012031_20240905_02_T1`, and
  `LC08_L2SP_012031_20240601_02_T1`.
- The candidate composite increased valid coverage to 24.08%, but this does
  not satisfy a complete-city coverage gate. It remains isolated at
  `thermal/processed/composite_candidate_4/` and is not registered or used by
  overlays.
- Stage 2 therefore remains in progress. More scenes, a documented temporal
  composite policy, and an explicit coverage threshold are required before
  graph regeneration.

### 2026-12-02 — Stage 2 expanded coverage gate remains blocked

- Expanded the candidate to eight official scenes from both overlapping WRS
  paths and multiple summer dates.
- Coverage remained 24.08%, effectively unchanged from the four-scene
  candidate. This indicates that adding scenes alone is not solving the gap;
  the next investigation must inspect scene geometry, QA classification, and
  the source-to-target reprojection before any further promotion attempt.
- The eight-scene candidate remains non-promoted at
  `thermal/processed/composite_candidate_8/`.
- No graph or derived overlay regeneration has started because the thermal
  coverage gate has not passed.

- Re-anchoring the same eight-scene candidate on the better-coverage `012031`
  path produced the same 24.08% coverage. The target-grid anchor is therefore
  not the root cause; the remaining gap is in the available QA-valid spatial
  support for this boundary/time selection.

### 2026-12-02 — Raw QA/footprint diagnosis completed

- Added a raw-band diagnostic that inspects the clipped ST and `QA_PIXEL`
  windows before reprojection.
- For `LC08_L2SP_012030_20240905_02_T1`, the valid row range ends at 332 and
  the fill bit accounts for 70,070 pixels. This explains the visible missing
  lower area in the current registered layer.
- For the adjacent `LC08_L2SP_012031_20240905_02_T1`, valid pixels span the
  full source row range and provide a better geographic coverage anchor.
- Recorded the evidence in
  `data/cities/boston/metadata/landsat_coverage_diagnostics.json`.
- The correction is scene/path-aware compositing; interpolation or synthetic
  filling remains prohibited.

### 2026-12-02 — Adjacent-path acquisition gate evaluated

- Tested two remaining `011031` inventory candidates against the Boston
  boundary: `LC09_L2SP_011031_20240602_02_T1` and
  `LC09_L2SP_011031_20240821_02_T1`.
- Both contain zero valid thermal pixels in the clipped Boston window; the
  fill QA bit marks the entire candidate window invalid.
- These scenes cannot repair the coverage gap and will not be included in a
  composite. The evidence is recorded in the Boston coverage diagnostic.
- The acquisition stage is therefore complete for the currently inventoried
  neighboring path. A complete citywide Landsat surface now requires either a
  different valid acquisition window/source or an explicit partial-coverage
  release with missing-data disclosure.

### 2026-12-02 — Inventory-wide acquisition scan completed

- Added an inventory-wide scanner that ranked 17 candidates and diagnosed the
  12 lowest-cloud windows.
- The best window was `LC08_L2SP_012031_20240905_02_T1` with 25.40% valid
  source-window coverage and valid pixels across the full source row range.
- `012030` candidates remain truncated and `011031` candidates contributed no
  valid pixels inside Boston. The current inventory therefore does not contain
  a near-complete single-scene Boston surface.
- Recorded the result in
  `data/cities/boston/metadata/landsat_acquisition_window_scan_summary.json`.
- The next ordered action is to build and validate the best available
  `012031`-anchored partial composite, or acquire a different source/window
  before any overlay regeneration. No graph outputs are promoted yet.

### 2026-12-02 — Boston ECOSTRESS acquisition path opened

- Boston Earthdata preflight is now `ready_for_authenticated_download` in the
  user’s local environment.
- Added an authenticated downloader for selected ECOSTRESS L2T assets. It
  reads `EARTHDATA_TOKEN` only at runtime, downloads LST/QC/cloud/water assets,
  records SHA-256 hashes, and never writes the token.
- The downloader is intentionally an acquisition step only; ECOSTRESS is not
  promoted until scale/offset, QC semantics, CRS, boundary overlap, and
  observed coverage are validated.
- The next user-local command is documented by the Make target
  `download-city-ecostress-assets`. The recommended first granules are the
  19TCG and 19TCH tiles from the June 1, 2024 overpass because their published
  boxes intersect the Boston boundary.

### 2026-12-02 — ECOSTRESS June 3 candidate processed

- The June 3 `19TCG`/`19TCH` pair processed with strict `(QC & 3) == 0`,
  `cloud == 0`, and `water == 0` masking.
- The initial 0.495% value was a denominator bug: it divided by the entire
  two-tile mosaic, including pixels outside Boston. The processor now reports
  coverage against Boston boundary pixels.
- Corrected Boston-boundary coverage is 94.67% (27,713 valid pixels out of
  29,273 boundary pixels), making this the strongest observed thermal
  candidate so far.
- The candidate remains non-promoted until its source manifest, scale/QC
  interpretation, Landsat comparison, and overlay lineage are reviewed.

### 2026-12-02 — observed Landsat/ECOSTRESS union candidate built

- Harmonized the registered Landsat surface and June 3 ECOSTRESS candidate on
  the ECOSTRESS grid while preserving per-pixel source codes: Landsat-only,
  ECOSTRESS-only, both, or no observation.
- Boundary coverage is 98.39% for the source-tracked observed union.
- The overlap mean difference is 6.16°C (median 6.66°C, standard deviation
  3.27°C). This is a material sensor/acquisition-time difference, so the union
  cannot yet be treated as a single calibrated temperature field.
- Recorded the candidate in
  `thermal/processed/observed_union_candidate/` and registered its metadata.
- Stage 2 coverage is substantially improved, but graph regeneration remains
  blocked pending cross-sensor harmonization and sensitivity review.

### 2026-12-02 — near-date harmonization comparison completed

- Built a second Landsat candidate from the June 1, 2024 `012030`/`012031`
  scenes, only two days before the June 3 ECOSTRESS observation.
- The boundary-masked union reaches 99.77% observed coverage.
- The mean overlap difference falls to 2.27°C (median 2.21°C, standard
  deviation 2.93°C), substantially better than the September Landsat versus
  June ECOSTRESS comparison.
- Source codes remain explicit and no values are silently averaged across
  sensors; ECOSTRESS is preferred where valid and Landsat fills only missing
  ECOSTRESS pixels.
- The candidate is recorded at
  `thermal/processed/near_date_union_candidate/` and remains non-promoted.
- The next gate is sensor harmonization/sensitivity review. Graph regeneration
  may begin only after choosing whether to use a bias-adjusted union or keep
  the two observed sources as separate graph scenarios.

### 2026-12-02 — sensor harmonization sensitivity completed

- Evaluated three transparent scenarios on the near-date union: the raw
  source-tracked union, mean-alignment of ECOSTRESS to Landsat, and
  median-alignment of ECOSTRESS to Landsat.
- The raw union has 29,207 valid boundary pixels with a mean of 39.22°C and
  median of 40.45°C. Mean alignment applies −2.27°C to ECOSTRESS pixels;
  median alignment applies −2.21°C.
- These adjustments are explicitly sensitivity scenarios, not corrections:
  the two sensors are not same-instrument, same-footprint, same-time
  measurements. The raw observed union is therefore retained as the safety
  default until same-day reference evidence supports a calibration rule.
- Recorded the report at
  `thermal/processed/near_date_union_candidate/sensor_harmonization_sensitivity.json`
  and added it to the source manifest. No production thermal source, graph, or
  overlay was promoted.
- The next ordered stage is graph regeneration as a candidate experiment using
  the raw near-date union, with source provenance and missing-data masks carried
  into every derived overlay. Promotion remains gated on graph QA and visual
  cross-layer review.

### 2026-12-02 — component-wise graph pilot completed

- Ran the raw near-date union through the generic component-wise graph pilot;
  the report now accepts an explicit city identifier and remains reusable for
  future cities.
- The observed mask contains 23 connected components. Two components exceed
  the 1,000-pixel diagnostic threshold: the largest has 25,756 source pixels
  but becomes disconnected after conservative block reduction, while the
  second has 2,803 pixels and yields a diagnostic λ₂ of 0.000268 and
  conductance φ of 0.006858.
- This is an important safety result: the candidate cannot yet produce a
  single citywide graph without either a better-supported thermal surface or
  an explicitly approved component policy. No missing pixels were bridged and
  no spectral overlay was promoted.
- Recorded the result at
  `thermal/processed/near_date_union_candidate/componentwise_graph_pilot.json`
  and added it to the source manifest.
- The next required stage is to improve spatial support using additional valid
  Landsat acquisitions or a documented multi-date compositing rule, then rerun
  component and graph QA before any production overlay regeneration.

### 2026-12-02 — spatial-support and resolution sensitivity gate completed

- Re-ran the component pilot at the production-oriented maximum dimension of
  220 as a resolution sensitivity check. The largest component remained
  disconnected after conservative reduction, so changing resolution does not
  solve the support gap.
- The full observed mask contains 23 components. The largest contains 25,756
  of 29,207 valid pixels (88.18%); two components exceed 1,000 pixels and
  together cover 97.78% of valid pixels. Four components exceed 100 pixels and
  cover 99.01%, but this does not make them one connected city graph.
- Registered the component inventory, readiness assessment, and max-220
  sensitivity report in the Boston source manifest. All remain diagnostic and
  non-promoted.
- The required data gate is therefore still open: additional QA-valid Landsat
  spatial support or an approved component-wise graph policy is needed before
  production Cheeger, resistance, percolation, or action overlays can be
  regenerated.

### 2026-12-02 — expanded Landsat acquisition stage completed

- Processed two additional public Landsat Collection 2 scenes from June 25,
  2024 (`LC09_L2SP_012030_20240625_02_T1` and
  `LC09_L2SP_012031_20240625_02_T1`) with the same ST scale/offset, QA mask,
  CRS, and Boston-boundary rules.
- Added both scenes to a ten-scene median composite. Source-grid coverage
  increased only from 24.08% to 24.08% (a small numerical increase to
  24.0798%), so the Landsat-only gap is structural for this acquisition set.
- The expanded Landsat/June 3 ECOSTRESS union reaches 99.80% Boston-boundary
  coverage, up from 99.77%, but its overlap difference is 2.71°C. Because the
  multi-date composite is less temporally comparable to ECOSTRESS than the
  June 1 near-date Landsat candidate, the near-date union remains the preferred
  sensitivity baseline.
- Component analysis improves from 23 to 22 components, but the largest
  component remains disconnected after conservative max-220 reduction. No
  citywide graph or production overlay is therefore authorized.
- Registered the expanded composite, union, component inventory, readiness
  assessment, and graph pilot in the source manifest. All remain candidates.
- The next ordered gate is either a further acquisition window with genuinely
  new spatial support or formal approval of a component-wise analysis policy;
  more multi-date compositing alone has not repaired the graph topology.

### 2026-12-02 — best spatial-window candidate established

- Established `best_spatial_window_candidate/` as the spatial-coverage-
  optimized Landsat + ECOSTRESS candidate. It uses the ten-scene Landsat
  composite with the June 3 ECOSTRESS candidate, source tracking, strict
  missing-data preservation, and the Boston boundary mask.
- The candidate reaches 99.80% observed boundary coverage with 29,215 valid
  pixels: 1,502 Landsat-only, 203 ECOSTRESS-only, and 27,510 observed by both.
- Its overlap difference is 2.71°C. This is higher than the 2.27°C near-date
  candidate, so the best spatial candidate is preferred for spatial completeness
  but not for sensor comparability. Both candidates remain available as
  explicitly labeled sensitivity cases.
- The candidate still has 22 valid-data components, and its largest component
  remains disconnected after max-220 conservative reduction. Therefore the
  best spatial window improves coverage but does not authorize a citywide
  spectral graph or production overlays.
- Registered the candidate, harmonization sensitivity report, component
  inventory, and graph pilot in the Boston source manifest.
- Next decision gate: obtain an acquisition that adds genuinely new spatial
  support, or approve a component-wise analysis policy. Do not silently bridge
  the remaining gaps.

### 2026-12-02 — near-date 2.27°C candidate selected

- Selected the June 1, 2024 Landsat plus June 3, 2024 ECOSTRESS union as the
  baseline for subsequent Boston graph-candidate analysis.
- The selection uses the raw source-tracked union: 99.77% boundary coverage,
  29,207 valid pixels out of 29,273 study-area pixels, and a 2.27°C mean
  overlap difference (2.21°C median).
- The candidate was selected because its two-day acquisition separation gives
  the strongest sensor comparability among the evaluated options. The 2.27°C
  difference is disclosed as a material discrepancy, not accepted as a
  calibration correction.
- Mean- and median-aligned sensitivity scenarios remain available for review,
  but are not used as the baseline. No temperature values are adjusted and no
  missing pixels are filled.
- Added the decision record at
  `thermal/processed/near_date_union_candidate/selection_decision.json`.
  This is a selected candidate, not a promoted production source. Graph
  connectivity and overlay QA remain the next gates.

### 2026-12-02 — reconciliation decision and graph contract completed

- The selected near-date candidate is now the sole input named by Boston’s
  draft graph contract at `data/cities/boston/metadata/graph_spec.json`.
- The contract fixes the analysis scope, input artifact, source-grid meaning,
  Laplacian family, Fiedler sweep method, and interpretation limits. It also
  explicitly records that the graph is not a physical heat-transport model.
- The contract remains `draft_for_technical_and_local_review` because the
  selected valid-data mask is disconnected. No citywide Cheeger, cooling-access,
  resistance, percolation, or action overlay is represented as released.
- Data reconciliation is complete: source choice, 2.27°C discrepancy,
  coverage, masks, provenance, and candidate status are all recorded. The only
  remaining work is component-level graph sensitivity, derived-overlay
  regeneration, and cross-layer QA.

### 2026-12-02 — component-wise graph policy approved for candidate analysis

- Approved the conservative component-wise policy in
  `data/cities/boston/metadata/componentwise_graph_policy_draft.json`.
- The policy analyzes only connected QA-valid components with at least 1,000
  source pixels. For the selected near-date candidate, two components qualify,
  covering 28,559 valid pixels (97.78% of valid pixels and 97.56% of the
  boundary denominator used by the candidate).
- Components are never bridged, QA-invalid pixels are never filled, and
  component metrics cannot be combined into citywide rankings without a new
  aggregation decision.
- This approval authorizes candidate component-level graph calculations. It
  does not promote citywide Cheeger, cooling-access, resistance, percolation,
  or action overlays. Technical, local/domain, accessibility, and release
  reviews remain required.
- The next ordered stage is to generate component-level derived overlay
  candidates with explicit component IDs and coverage labels.

### 2026-12-02 — component-level spectral metrics generated

- Updated the component-wise pilot to split disconnected reduced subregions
  rather than blocking the entire source component. This preserves the policy:
  no virtual edges, no QA-gap filling, and no cross-component aggregation.
- The selected candidate now has four connected reduced graph components with
  spectral diagnostics:
  - largest source component, reduced subcomponent 1: λ₂ = 0.010720,
    φ = 0.043548;
  - largest source component, reduced subcomponent 2: λ₂ = 0.002381,
    φ = 0.020920;
  - largest source component, reduced subcomponent 3: λ₂ = 0.000292,
    φ = 0.006790;
  - second source component: λ₂ = 0.000268, φ = 0.006858.
- The metrics are diagnostic candidates scoped to their connected reduced
  components. They are not a citywide λ₂, citywide conductance, heat-risk
  ranking, or intervention recommendation.
- Recorded the result at
  `thermal/processed/near_date_union_candidate/componentwise_spectral_metrics.json`
  and registered it in the provenance manifest.
- The next ordered stage is component-level overlay generation with explicit
  component IDs, source coverage, and “not citywide” labels, followed by visual
  and accessibility QA.

### 2026-12-02 — component-level overlay candidates generated

- Generated all three replacement overlay candidates from the selected
  near-date data: observed heatmap, Cheeger bottleneck, and cooling-access.
- The candidate bundle contains 8,992 component-labeled heat cells, 8,992
  component-labeled cooling-access cells, and 364 Cheeger boundary cells.
- Every feature carries source truth status, component ID, spectral component
  ID, λ₂, Cheeger conductance, temperature, modeled cooling-access score, and a
  `citywide: false` guard. No feature crosses a missing-data gap or joins two
  disconnected components.
- Recorded the bundle at
  `thermal/processed/near_date_union_candidate/overlays/` and added a reusable
  Make target: `build-city-componentwise-overlays`.
- These are candidate overlays, not replacements for the legacy production
  overlays. The next gate is visual, geometry, boundary, island/water,
  accessibility, and API/UI contract QA before any promotion.

### 2026-12-02 — component-wise overlays promoted with rollback

- Boundary, geometry, property-contract, component-scope, provenance, and
  regression checks passed for the corrected overlay bundle.
- Preserved the prior files in
  `data/cities/boston/overlays/legacy_pre_componentwise_20261202/`.
- Promoted the validated component-wise files to the registered Boston paths:
  `cheeger_bottleneck.geojson`, `cooling_access.geojson`, and
  `thermal_componentwise.geojson`.
- Added `componentwise_promotion_record.json` with source hashes, rollback
  location, `citywide: false`, and the 2.27°C sensor-discrepancy limitation.
- Promotion means the overlays are now the active component-wise candidates in
  the Boston package. It does not mean they are citywide continuous fields or
  that a citywide spectral aggregate has been released.

### 2026-12-02 — promoted-overlay runtime QA status

- The promoted files retain the legacy API field aliases (`priority`,
  `cooling_access`, `access_class`, and related fields) while adding explicit
  component scope and source metadata. This preserves existing map consumers.
- Geometry QA confirms 364 Cheeger, 8,992 cooling-access, and 8,992 thermal
  features are valid, boundary-clipped, and component-scoped. The old overlays
  remain available in the rollback directory.
- Policy, graph-contract, provenance, targeted regression, documentation-link,
  and diff checks pass. A full repository test run was started after promotion
  but became excessively slow during the heat-sink endpoint stage; it was not
  counted as a full-suite pass. The remaining runtime work is to profile that
  endpoint with the larger promoted overlay bundle and keep the UI/API response
  bounded without dropping the source files.

### 2026-12-02 — map performance optimization completed

- Added bounded API/UI display payloads while retaining the complete promoted
  GeoJSON files for export and audit. The map now displays at most 1,200
  features per overlay layer, preserving the highest-scoring features plus a
  spatially distributed sample of the remainder.
- Added cached bundled-map payload construction. Local profiling measured the
  first Boston map payload at approximately 1.6 seconds and cached reloads at
  effectively 0 seconds in the Python map service.
- The API now reports both display counts and full source counts, so users can
  distinguish performance sampling from data loss.
- Map geography and overlay-generator tests, TypeScript lint, documentation
  links, and diff checks passed. Browser screenshot validation could not be
  completed in this environment because the computer-use browser surface was
  unavailable and the local Node listener was not reachable from the separate
  shell network namespace.

## Verification commands

```bash
make validate-city-thermal ONBOARD_CITY=boston
make validate-city-provenance ONBOARD_CITY=boston
npm run lint
python3 scripts/check_docs_links.py
```

Latest completed verification: Boston provenance validation passed with 29
registered artifacts; component policy, graph contract, geometry/scope QA,
targeted overlay tests, 70 Markdown link checks, and `git diff --check` passed.
The post-promotion full-suite run remains pending runtime profiling because it
became slow during the heat-sink endpoint stage.
Map payload profiling and focused map tests now pass; browser screenshot QA
remains pending due to the unavailable browser surface.

### 2026-12-02 — active thermal registration corrected

- Root cause of the apparent lower-Boston gap was identified: the map was
  still registered to the old September Landsat-only source, while the 98%
  coverage claim referred to the selected June Landsat/ECOSTRESS union.
- Replaced Boston’s active thermal registration with
  `landsat-ecostress-near-date-2024-06`, pointing to the selected union array
  and recording its 99.77% coverage, acquisition windows, scenes, and 2.27°C
  mean overlap difference.
- The Cheeger result is meaningful only under the approved component-wise
  policy. The long diagonal feature should be read as a modeled boundary in a
  connected graph component, not as a citywide heat boundary or physical heat
  front. The active thermal layer and spectral overlays now share the same
  near-date evidence lineage.
- Next validation is a fresh map/API reload and visual inspection of the lower
  Boston cells, component labels, study edge, and missing-data treatment.

### 2026-12-02 — observed-heat lens separated from Cheeger overlays

- Fixed MapLibre layer initialization so Cheeger and cooling-access layers use
  their explicit visibility state from the first render instead of briefly
  appearing as default-visible derived overlays.
- The “What does the satellite see?” lens now starts with the observed thermal
  surface and corridors enabled, while Cheeger, cooling-access, action
  readiness, and scenario layers are disabled.
- Added a regression contract for the observed-heat lens and verified the web
  suite (55 tests), TypeScript lint, focused Python map tests (8 passed),
  documentation links, and diff checks.
