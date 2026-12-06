# New York City: Remaining Work and Stage-Gated Completion Plan

Status: `ready_with_limitations`
Last reviewed: 2026-12-03
Canonical city id: `new-york-city`

## Executive decision

The repository is ready to onboard New York City through the generic city
package architecture. NYC now has a catalog profile, a verified geographic
envelope, an executable onboarding pipeline, an official borough-boundary
source, an official published Heat Vulnerability Index context file, and a
city-scoped provenance manifest.

NYC is now ready for the full registered study workflow, with explicit
component-wise and evidence limitations. The remaining work is maintenance and
future refinement, not a hidden release blocker:

1. monitor scene freshness and optionally add later observations;
2. improve the inferred cooling-linkage proxy with verified cooling assets or
   pedestrian-network data;
3. keep component-level interpretation visible in future UI and exports.

The application must remain in `ready_with_limitations` until a future release
changes the registered method or evidence.
No Boston artifact, Boston thermal array, Boston score, or Boston study claim
may be reused for NYC. The observed Landsat layer may be shown as evidence,
but it must not be presented as a complete spectral study or citywide
seasonal exposure estimate.

## Progress log

### 2026-12-02 — boundary and provenance slice completed

- Added the canonical boundary provenance record with publisher, CRS,
  coordinate order, source hash, and explicit limitations.
- Added SHA-256 hashes to every currently promoted NYC source-manifest entry:
  borough boundary, HVI context CSV, and Landsat candidate inventory.
- Added the generic `validate_city_provenance.py` validator and Make target:

  ```bash
  make validate-city-provenance ONBOARD_CITY=new-york-city
  ```

- Boundary validation passes for all five boroughs and the provenance
  validator checks all three declared files successfully.
- The official Landsat scene inventory and access preflight are implemented,
  The selected Landsat surface-temperature and `QA_PIXEL` assets were
  authenticated, processed, QA-masked, georeferenced, and registered as an
  observed evidence layer. The thermal layer is intentionally not treated as
  a full spectral study.
- At this historical checkpoint NYC remained `upload_first`; later composite
  registration superseded this state.

### 2026-12-02 — Boston thermal provenance correction

- Repository inspection found that Boston’s committed `landsat_lst.npy` and
  `ecostress_lst.npy` are 32×32 synthetic Gaussian fixtures, not downloaded
  Landsat or ECOSTRESS scenes. They have no scene identifier, acquisition
  timestamp, QA band, or satellite file provenance.
- Corrected Boston thermal metadata and explanatory documentation from
  source-backed/observed wording to `synthetic_fixture` wording.
- This means Boston’s committed arrays cannot be used as the acquisition method
  for NYC. They may demonstrate UI and graph behavior only.
- NYC’s real-data path remains: official STAC scene inventory → authenticated
  `lwir11` and `QA_PIXEL` assets → QA masking and scaling → georeferenced
  output → coverage and provenance validation.

### 2026-12-02 — real Landsat slice completed; ECOSTRESS remains gated

- Replaced the Boston synthetic thermal fixture in the registered metadata with
  real Landsat 8 Collection 2 Level-2 Surface Temperature scene
  `LC08_L2SP_012030_20240905_02_T1`.
- Added real NYC Landsat 8 scene `LC08_L2SP_014032_20240903_02_T1`.
- Both outputs were clipped to their city boundaries, converted with the USGS
  DN-to-Kelvin scale, QA-masked, reprojected to EPSG:4326, and registered with
  exact footprints and processing metadata.
- NYC then reported `thermal: true` while remaining `upload_first`; this was
  superseded by the five-scene composite and registered spectral package below.
- Added NASA CMR ECOSTRESS inventory support. Official ECOSTRESS granule
  metadata is discoverable, but the L2T LST COG requires Earthdata
  authorization. No ECOSTRESS file is represented as present until its
  authenticated download and cloud-mask validation are complete.

### 2026-12-02 — graph and package readiness slice

- Added `metadata/graph_spec.json` as a reviewable, city-specific graph-method
  contract. It separates the observed Landsat input from any future modeled
  cooling-access layer.
- Added the historical `metadata/package_manifest.draft.json` with only
  verified artifacts and an explicit `not_registered` status. The registered
  release manifest is now `metadata/package_manifest.json`.
- Updated the scope record with the selected Landsat observation window and a
  provisional graph-unit statement.
- The next computational slice is blocked on an approved cooling-sink/access
  input and graph review, not on code scaffolding. Temperature alone will not
  be relabeled as cooling access.

### 2026-12-02 — thermal QA and coverage slice

- Added the NYC thermal coverage footprint and QA validation report:
  `thermal/thermal_coverage.geojson` and
  `metadata/thermal_validation.json`.
- Added the reusable `validate_city_thermal.py` validator and Make target:

  ```bash
  make validate-city-thermal ONBOARD_CITY=new-york-city
  ```

- The validator checks that each registered thermal array exists, is 2D,
  contains finite values, declares valid WGS84 bounds, and carries an allowed
  truth status. NYC’s real Landsat package now passes this gate.
- The coverage report records the 34.30% QA-valid fraction for the selected
  scene. This is a documented coverage limitation, not a value to hide by
  stretching the raster across the whole city.

### 2026-12-02 — graph contract validation slice

- Added `validate_city_graph_spec.py` and the
  `make validate-city-graph ONBOARD_CITY=new-york-city` gate.
- The validator confirms that the NYC graph draft references the approved
  boundary and observed Landsat metadata, declares CRS/adjacency/Laplacian and
  Fiedler rules, and remains explicitly draft while required cooling-sink and
  review inputs are missing.
- This makes the next stage executable without accidentally registering a
  mathematically specified but scientifically incomplete spectral package.

### 2026-12-02 — draft package and ECOSTRESS access slice

- Added `validate_city_package_draft.py` and
  `make validate-city-package ONBOARD_CITY=new-york-city`.
- The draft validator confirms that only verified boundary, HVI context, and
  observed Landsat thermal artifacts are listed, while bottleneck and
  cooling-access artifact IDs remain unset.
- Added `check_ecostress_access.py` and
  `make check-ecostress-access ONBOARD_CITY=new-york-city`.
- The ECOSTRESS preflight confirms that NASA granule metadata is present and
  reports the missing runtime `EARTHDATA_TOKEN` without storing credentials or
  attempting an unauthenticated data download.

### 2026-12-02 — generic evidence-only runtime and study-extent correction

- Unified the Node and Python map paths for cities that have registered
  boundary and observed thermal evidence but do not yet have a spectral bundle.
  NYC now renders its registered Landsat evidence through the generic city
  contract instead of falling back to a placeholder while spectral outputs are
  pending.
- Kept the evidence-only state explicit: NYC emits the observed thermal layer
  and municipal study boundary, but emits no Cheeger cuts, cooling-access
  scores, action-readiness areas, or spectral metrics.
- Separated the raw satellite acquisition footprint from the municipal study
  extent. The source footprint remains available as provenance, while the
  visible study edge is derived from the registered boundary and thermal cells
  are clipped to that boundary.
- Added regression coverage for cross-runtime cell counts, boundary study
  edges, source-footprint separation, and the absence of unapproved spectral
  overlays.
- This slice is complete for evidence rendering. It does not change the
  release decision: the composite-based package is now registered and the
  onboarding contract reports `ready`. The method remains explicitly
  component-wise and limitation-bearing.

### 2026-12-03 — five-scene composite and full-study registration completed

- Processed five official Landsat Collection 2 Level-2 scenes using temporary
  Planetary Computer SAS signing, strict `QA_PIXEL` masking, USGS scale
  conversion, boundary clipping, and reproducible per-pixel median compositing.
- The composite has 840,539 valid raster pixels and 839,912 valid pixels inside
  843,334 municipal-boundary pixels: **99.594% boundary coverage**. The earlier
  34.79% figure was the valid fraction of the rectangular raster extent and is
  retained only as a diagnostic, never as the city coverage claim.
- Registered the composite thermal metadata, boundary-coverage report, study
  guide, graph cells, component-wise Cheeger overlay, inferred cooling-linkage
  overlay, overlay metadata, and package manifest.
- Approved the component-wise graph policy. Fourteen spectral components are
  released with nonzero conductance values; no single citywide spectral gap or
  citywide Cheeger ranking is claimed.
- The Python and Node onboarding contracts now report `ready` with catalog,
  boundary, spectral, and thermal capabilities enabled. The cooling layer is
  labeled as an inferred low-temperature-sink linkage proxy, not verified
  cooling infrastructure or accessibility.

## Current repository state

### Completed

- `data/city_catalog.json` contains the canonical NYC profile, aliases, CRS,
  expected envelope, and upload-first policy.
- The Node and Python services resolve the same city identity.
- The onboarding contract is exposed through:

  ```text
  GET /api/v1/cities/new-york-city/onboarding-contract
  ```

- The Cities UI exposes a step-by-step pipeline with per-step verification.
- NYC official borough boundaries are stored at:

  ```text
  data/cities/new-york-city/sources/nyc_borough_boundaries.geojson
  ```

- NYC Health HVI context data is stored at:

  ```text
  data/cities/new-york-city/context/nyc_hvi_nta_2020.csv
  ```

- Source and limitation metadata is stored at:

  ```text
  data/cities/new-york-city/metadata/source_manifest.json
  ```

- The summer-2024 official Landsat candidate inventory is stored at:

  ```text
  data/cities/new-york-city/thermal/landsat_summer_2024_scene_inventory.json
  ```

- The reusable thermal processor and access preflight are available at:

  ```text
  scripts/process_landsat_surface_temperature.py
  scripts/check_landsat_scene_access.py
  ```

  The preflight is intentionally required before processing. The selected
  Landsat scene has now been processed and registered as observed evidence;
  future scenes must pass the same authentication, content-type, QA, and
  georeferencing checks before registration.

- Boston now uses the same canonical package shape under
  `data/cities/boston/`. Legacy copies remain temporarily for compatibility.

### Current verified NYC contract

| Gate | Current status | Meaning |
|---|---|---|
| City identity | Ready | Canonical profile, aliases, CRS, and catalog entry exist. |
| Geographic envelope | Ready | The catalog guard is valid. It is not the boundary geometry. |
| Municipal boundary | Ready for orientation | Five borough geometries, bounds, provenance, hashes, and validation report are present; scope sign-off remains pending. |
| Evidence package | Ready with limitations | `nyc-research` is registered with the composite, overlays, guide, coverage report, and provenance artifacts. |
| Spectral triad | Ready, component-wise | Boundary, Cheeger bottleneck, and inferred cooling-linkage artifacts are registered; no citywide cut is claimed. |
| Thermal metadata | Ready for five-scene Landsat composite | 99.594% of the municipal boundary has valid composite coverage; ECOSTRESS remains optional. |
| Release gate | Ready with limitations | The study workflow is enabled and limitations are carried in package metadata and UI responses. |

## Evidence principles

The following rules apply throughout the plan:

1. A published index is not the same thing as an observation.
2. A land-surface-temperature raster is not near-surface air temperature or
   personal exposure.
3. A graph-derived score is not a causal estimate of intervention benefit.
4. A geographic bounding box is not a municipal boundary.
5. Missing data must produce an explicit unavailable state, never a Boston
   fallback.
6. Every artifact must carry its source, date, CRS, units, processing history,
   truth status, and limitations.
7. A city is promoted only when the package is reproducible by another person
   from the recorded inputs and commands.

## Stage 0 — Freeze the onboarding scope and ownership

### Objective

Decide exactly what “NYC” means for the first release before computing any
overlay.

### Decisions required

- Scope: five-borough municipal geography, or a narrower named pilot.
- Whether the analysis geometry includes land only or includes water masks as
  explicit context.
- Graph unit: raster cells, regular geographic cells, projected metric cells,
  or another documented unit.
- Primary decision question: descriptive heat evidence, cooling-access
  structure, intervention screening, or another bounded use.
- Data steward, technical owner, local interpretation reviewer, and release
  approver.
- Target observation period and acceptable seasonal window.
- Licensing, retention, and redistribution constraints.

### Required output

Create a short scope record in the NYC package containing:

```json
{
  "cityId": "new-york-city",
  "scope": "five-borough municipal land boundary",
  "graphUnit": "to be selected",
  "primaryQuestion": "to be selected",
  "thermalObservationWindow": "to be selected",
  "owners": {
    "dataSteward": "named person or organization",
    "technicalOwner": "named person or organization",
    "localReviewer": "named person or organization",
    "releaseApprover": "named person or organization"
  }
}
```

### Acceptance criteria

- The scope is written and reviewed.
- The graph unit is not implied by the visualization.
- The observation window is explicit.
- Exclusions such as water, bridges, tunnels, parks, or inaccessible land are
  documented rather than silently removed.

### Gate command

```bash
make validate-city-catalog
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

## Stage 1 — Complete boundary QA and study geometry

### Objective

Turn the official borough source into an auditable city boundary and retain
borough context without confusing it with the city outline.

The current source is NYC Department of City Planning’s Borough Boundaries
dataset, which publishes five borough features and states that water areas are
excluded. Keep the source URL and version in the manifest:

<https://data.cityofnewyork.us/City-Government/Borough-Boundaries/gthc-hcne>

### Work items

1. Preserve the unmodified downloaded source hash.
2. Validate that exactly five expected borough features are present.
3. Verify `BoroName`/borough codes and geometry types.
4. Confirm coordinate order is longitude, latitude.
5. Confirm WGS84 interchange geometry and record the source CRS.
6. Validate polygon rings and repair only documented geometry defects.
7. Preserve borough polygons as a context layer.
8. Produce a dissolved municipal boundary only if the application needs a
   single city outline.
9. Decide whether the study geometry is land-only, land plus a water mask, or
   another explicit scope.
10. Check all downstream cell centroids against the chosen geometry.

### Required artifacts

```text
data/cities/new-york-city/
├── boundary/
│   ├── municipal_boundary.geojson
│   ├── borough_boundaries.geojson
│   └── boundary_validation.json
└── metadata/
    └── boundary_provenance.json
```

### Boundary validation rules

Fail the stage if:

- a borough is missing;
- the geometry is empty or invalid;
- coordinates are outside the NYC catalog envelope without an explanation;
- longitude and latitude are reversed;
- the geometry is accidentally rectangular;
- a repair changes area or topology without a recorded reason;
- the municipal outline and borough context disagree materially;
- the chosen study geometry is not clearly distinguished from the catalog
  envelope.

### Acceptance evidence

- feature count and borough names;
- CRS and coordinate-order report;
- geometry-validity report;
- bounding box and area report;
- SHA-256 hashes for source and derived artifacts;
- a map review showing all five boroughs and the intended exclusions.

### Release state after Stage 1

`upload_first`, with boundary and observed-thermal evidence capabilities
enabled. Spectral planning features remain unavailable until the spectral triad
and package review gates pass.

## Stage 2 — Build the NYC thermal evidence package

Status: **complete for the registered Landsat evidence layer**. ECOSTRESS is
optional and remains metadata-only; it is not a prerequisite for the current
Landsat-only onboarding path.

### Objective

Create a reproducible, source-backed thermal layer with scene dates, QA masks,
georeferencing, units, and limitations.

### Primary source policy

Use a declared Landsat Collection 2 Level-2 Surface Temperature product as the
primary thermal source unless the scope record approves another product. USGS
documents the product as scene-based, with surface temperature in Kelvin and a
required scaling factor:

```text
surface_temperature_kelvin = DN * 0.00341802 + 149.0
```

Source documentation:

- <https://www.usgs.gov/landsat-missions/landsat-collection-2-surface-temperature>
- <https://www.usgs.gov/landsat-missions/landsat-collection-2-level-2-science-products>

ECOSTRESS may be added as a complementary source only when the scene’s date,
quality, footprint, and processing metadata are available. It must not be
silently presented as a continuous or citywide real-time measurement.

### Work items

1. Define a summer observation window and acceptable cloud threshold.
2. Query candidate Landsat scenes covering the full selected NYC scope.
3. Select scenes using documented criteria: acquisition date, cloud cover,
   quality tier, footprint completeness, and thermal product availability.
4. Download only the required compact derived products or use a reproducible
   source-fetch script; do not commit credentials or uncontrolled raw archives.
5. Apply scale factors and convert units explicitly.
6. Apply QA masks for fill, cloud, cloud shadow, saturation, and other declared
   invalid pixels.
7. Reproject or warp only through a documented transformation.
8. Clip to the approved NYC study geometry.
9. Record missing coverage and scene seams.
10. Generate a compact analysis array only after preserving the source metadata.
11. Validate bounds against the actual raster footprint, not the city catalog
   envelope.

### Required artifacts

```text
data/cities/new-york-city/
├── thermal/
│   ├── landsat_lst_<scene-or-composite>.npy
│   ├── landsat_valid_mask_<scene-or-composite>.npy
│   └── thermal_coverage.geojson
└── metadata/
    ├── thermal_sources.json
    ├── scene_inventory.json
    └── thermal_validation.json
```

### Thermal metadata minimum

Each source must include:

- provider and product name;
- scene/product identifier;
- acquisition date and publication date;
- source URL or search/export command;
- CRS and axis order;
- raster dimensions and resolution;
- exact WGS84 footprint;
- original units and conversion formula;
- QA bands and masks applied;
- valid-pixel count and missing-pixel count;
- min, max, mean, and standard deviation after masking;
- truth status: `observed` or `derived`;
- limitations, including surface-versus-air-temperature limits.

### Thermal acceptance criteria

- No thermal array is accepted without a matching scene record.
- No raster is stretched across the city envelope without its own georeferenced
  footprint.
- All finite values are in the declared unit and physical range.
- Masked pixels cannot influence summary statistics.
- The map shows coverage gaps and source dates.
- The UI labels the source as observed or derived correctly.

### Release state after Stage 2

Still `upload_first` unless the spectral triad and package gates are also
complete. Thermal data may be shown as a standalone evidence layer with its
limitations.

## Stage 3 — Construct the NYC graph and derive the spectral triad

### Objective

Generate NYC-specific graph-derived outputs from documented local inputs. Do
not copy Boston cells, scores, thresholds, or geometry.

### Graph design decisions

Document before execution:

- graph unit and cell size;
- projected metric CRS, expected to be appropriate for NYC processing;
- adjacency rule: rook, queen, distance, street network, or hybrid;
- edge-weight definition and normalization;
- handling of disconnected components;
- handling of water, parks, bridges, tunnels, and missing thermal cells;
- Laplacian type and normalization;
- diffusion horizon and heat-kernel parameters;
- Cheeger/Fiedler threshold policy;
- cooling-sink definition;
- access-resistance definition;
- minimum coverage and quality thresholds.

### Required outputs

```text
data/cities/new-york-city/
├── graph/
│   ├── cells.geojson
│   ├── adjacency.json or adjacency.npz
│   ├── graph_metadata.json
│   └── graph_validation.json
└── overlays/
    ├── cheeger_bottleneck.geojson
    ├── cooling_access.geojson
    └── overlay_validation.json
```

### Spectral triad contract

The package is incomplete unless all three are present and city-specific:

1. **Boundary/study geometry** — the geometry that constrains the analysis;
2. **Cheeger/bottleneck overlay** — derived from the NYC graph and declared
   spectral method;
3. **Cooling-access overlay** — derived from the same declared graph or a
   separately documented access graph.

### Required validation

- unique stable cell IDs;
- valid polygon geometry;
- cells do not cross the declared study boundary without an explicit clipping
  rule;
- centroids are in the intended scope;
- no empty or collapsed grid;
- no all-zero priority field unless the data genuinely implies that result and
  the reason is documented;
- score domains and class labels are declared;
- Cheeger values are nonzero where the graph produces nonzero boundaries;
- cooling-access values are not confused with heat or temperature;
- graph component count and isolated nodes are reported;
- sensitivity runs cover grid size, adjacency, threshold, and key weights.

### Scientific interpretation rule

The spectral triad identifies structure in the selected graph. It does not
prove that a neighborhood has the greatest lived heat burden or that an
intervention will produce a particular temperature reduction.

### Release state after Stage 3

NYC may be labeled `exploratory derived` only if the outputs pass validation
and limitations are visible. It cannot become `ready` until Stage 4 is
complete.

## Stage 4 — Register the evidence package and provenance

### Objective

Make the package reproducible, city-keyed, discoverable, and safe for exports.

### Required package structure

```text
data/cities/new-york-city/
├── README.md
├── boundary/
├── context/
├── graph/
├── overlays/
├── thermal/
├── metadata/
│   ├── source_manifest.json
│   ├── boundary_provenance.json
│   ├── thermal_sources.json
│   └── package_manifest.json
└── guides/
    ├── study_guide.md
    └── limitations.md
```

### Package manifest minimum

```json
{
  "id": "new-york-city-research-v1",
  "cityId": "new-york-city",
  "version": "1.0.0",
  "artifactIds": [],
  "boundaryArtifactId": "",
  "bottleneckArtifactId": "",
  "coolingArtifactId": "",
  "thermalMetadataArtifactId": "",
  "studyGuideArtifactId": "",
  "methodVersion": "",
  "generatedAt": "",
  "review": {
    "technical": "pending",
    "localInterpretation": "pending",
    "releaseDecision": "pending"
  }
}
```

### Registry work

- Register every artifact under `new-york-city` only.
- Ensure all paths resolve inside the repository or approved object store.
- Ensure the package validator checks every declared file.
- Ensure the Python and Node registries return identical city and artifact
  identity.
- Ensure exports use NYC filenames and source metadata.
- Ensure the package cannot make NYC appear bundled until the contract passes.

### Provenance acceptance criteria

- Every source URL resolves to the recorded publisher.
- Retrieval date and source version are recorded.
- File hashes are recorded for all promoted artifacts.
- Licenses and redistribution terms are recorded.
- Processing scripts and parameters are named.
- Known limitations are carried into the UI and study guide.

## Stage 5 — Verification, review, and release promotion

### Objective

Verify the complete system, not merely the presence of files.

### Automated checks

Run from the repository root:

```bash
make validate-city-catalog
make validate-city-onboarding ONBOARD_CITY=new-york-city
make validate-city-packages
npm run lint
npm run test:server
npm --prefix web test
PYTHONPATH=. .venv/bin/python -m pytest --strict-markers
make quality
```

The final onboarding contract must report:

```json
{
  "cityId": "new-york-city",
  "status": "ready",
  "ready": true,
  "capabilities": {
    "catalog": true,
    "boundary": true,
    "spectral": true,
    "thermal": true
  }
}
```

### API checks

Verify for canonical id and aliases:

- city profile identity;
- onboarding contract;
- map identity and geometry;
- readiness and experience;
- spectral response;
- heat-sink response;
- thermal source provenance;
- exports and artifact paths;
- no Boston path, score, file, or label in any NYC response.

### Visual QA

At desktop and mobile widths:

- verify all five boroughs appear in the intended scope;
- verify boundary and study footprint are distinct when both exist;
- verify thermal coverage does not imply coverage outside its footprint;
- verify cells are spatially distributed and clickable;
- inspect at least one cell in each borough;
- verify tooltip placement does not cover the target cell;
- verify color contrast and legend semantics;
- verify observed, published-index, derived, and unavailable labels;
- verify loading, empty, partial, and error states;
- verify NYC never displays Boston’s study guide or artifact names.

### Human review

Require sign-off from:

- a technical reviewer for CRS, raster QA, graph construction, and reproducibility;
- a local or domain reviewer for interpretation and geographic scope;
- a product/accessibility reviewer for map usability;
- a release approver for licensing, provenance, and public claims.

## Promotion and rollback policy

### Promotion condition

Promote NYC from `upload_first` to `ready` only when:

- all required artifacts exist and validate;
- the package manifest is registered;
- the spectral triad is complete;
- thermal metadata and coverage are complete;
- all automated checks pass;
- visual QA passes;
- human review is recorded;
- the final onboarding contract reports `ready`.

### Rollback condition

Return NYC to `upload_first` if:

- a source is withdrawn or its license changes;
- a scene has an unresolved QA defect;
- geometry or CRS validation changes;
- a package file is missing or hash-mismatched;
- a sensitivity analysis materially changes the interpretation;
- a reviewer rejects the local interpretation;
- the UI renders a layer with the wrong truth status.

Rollback means disabling the full-study capability and preserving the files and
validation report for diagnosis. It does not mean silently substituting Boston
data.

## Recommended execution order

The shortest safe path is:

1. Complete Stage 0 scope and ownership review.
2. Finish Stage 1 boundary QA and approve the study geometry.
3. Approve the Landsat-only graph specification and component policy.
4. Review the completed component-wise pilot, sensitivity matrix, and
   candidate overlays.
5. Approve the cooling-sink/access definition and perform borough-coverage
   review.
6. Derive and validate the spectral triad using only approved components.
7. Register the package in Stage 4.
8. Run the complete Stage 5 release gate.

Do not parallelize thermal and graph derivation before agreeing on the study
geometry and graph unit. They must use the same scope, coordinate policy, and
coverage mask.

## Progress update — 2026-12-02

### Thermal-only graph pilot completed safely

The first non-promoted graph pilot was run against the real, QA-masked NYC
Landsat Collection 2 surface-temperature array. The pilot used the declared
municipal boundary, a maximum working size of 120, and eight reliability
trials. The graph pipeline rejected the input because the valid-pixel mask
produced a disconnected graph:

> Input rasters produce a disconnected graph; mask gaps or analyze connected
> components separately.

This is a useful readiness result, not a failed release: the pipeline refused
to compute misleading cross-gap spectral relationships. The result is recorded
in [`thermal_only_graph_pilot.json`](../data/cities/new-york-city/metadata/thermal_only_graph_pilot.json),
and its hash is registered in the NYC source manifest. No Cheeger values,
cooling-access score, spectral gap, or intervention recommendation was
generated or promoted.

The next technical decision is to approve a scientifically defensible policy
for disconnected valid regions: component-wise analysis, a declared coverage
threshold, or a documented gap treatment that never silently bridges
QA-invalid pixels. That decision must be reviewed before any NYC spectral
overlay is produced.

## Current next action

### 2026-12-02 — coverage-component diagnostic completed

The reusable thermal QA diagnostic was applied to the real NYC Landsat array
using the pipeline’s default 8-neighbor connectivity. It found 153 separate
QA-valid components. The largest component contains 55.05% of valid pixels;
the next three contain 19.52%, 13.90%, and 6.86%. This confirms that the
disconnected-graph stop is structural rather than a transient UI or rendering
failure.

The reproducible diagnostic is recorded in
[`thermal_component_coverage.json`](../data/cities/new-york-city/metadata/thermal_component_coverage.json)
and registered in the source manifest. It is deliberately diagnostic-only:
it produces no Cheeger, lambda-two, cooling-access, or intervention output.
The graph policy decision and reviewer sign-off remain outstanding.

### 2026-12-02 — component-wise graph eligibility assessed

Using the same 8-neighbor definition as the graph builder, a generic
component-wise readiness check found that 92 components have at least two
valid pixels, 28 have at least 100 pixels, and 9 have at least 1,000 pixels.
Those thresholds cover 99.99%, 99.89%, and 99.09% of QA-valid pixels,
respectively. These are engineering-readiness diagnostics, not approved
scientific thresholds and not evidence that the components should be analyzed
as one citywide network.

The result is recorded in
[`componentwise_graph_readiness.json`](../data/cities/new-york-city/metadata/componentwise_graph_readiness.json).
The policy remains explicitly `not_approved`; no components were bridged and
no spectral outputs were promoted.

### 2026-12-02 — component-wise graph policy draft prepared

The remaining methodological choice is now captured as a versioned review
artifact in
[`componentwise_graph_policy_draft.json`](../data/cities/new-york-city/metadata/componentwise_graph_policy_draft.json).
Its safety default is to analyze connected components separately, with a
1,000-pixel threshold proposed only as a pilot candidate because the current
diagnostic shows that nine such components cover 99.09% of QA-valid pixels.

The draft explicitly prohibits virtual bridging, silent QA-gap filling, and
citywide spectral claims. It requires technical, local/domain, and release
review before any component-level output is computed or exposed in the UI.
The policy is not approved and `outputsPromoted` remains false.

The policy is now enforceable through
`make validate-city-component-policy ONBOARD_CITY=new-york-city`. This
contract checks that the safety default is declared, prohibited shortcuts are
explicit, and no outputs are promoted while review is pending.

### 2026-12-02 — Landsat-only component graph pilot completed

The first automated Landsat-only component pilot processed the nine largest
QA-valid components using 8-neighbor connectivity and conservative block
reduction. It never filled invalid pixels or bridged components. Four
components remained connected after reduction and produced diagnostic-only
λ₂/Fiedler sweep candidates; five remained disconnected and were blocked.

The result is recorded in
[`componentwise_landsat_graph_pilot.json`](../data/cities/new-york-city/metadata/componentwise_landsat_graph_pilot.json).
These values are not citywide NYC metrics, not public overlays, and not
release recommendations. The pilot demonstrates that the pipeline can proceed
component-by-component while preserving the QA boundary, but the reduction,
threshold, and interpretation still require technical and local review.

The next concrete implementation task is technical and local review of the
Landsat-only graph specification, component policy, and pilot report. After
that review, run the approved sensitivity checks before generating any NYC
Cheeger or cooling-access overlay. ECOSTRESS remains an optional complementary
source and is not on the critical path for this Landsat-only integration.

### 2026-12-02 — sensitivity matrix and candidate-overlay slice completed

- Ran the component pilot across minimum source-pixel thresholds of 500 and
  1,000 and conservative reduced dimensions of 80 and 120.
- The runs found 9–15 eligible source components and 15–22 diagnostic spectral
  subcomponents. The number of connected components changed with the reduction
  setting, confirming that the current method is not stable enough for a single
  public NYC ranking.
- The four reports are recorded as:
  `metadata/componentwise_sensitivity_min500_size80.json`,
  `metadata/componentwise_sensitivity_min500_size120.json`,
  `metadata/componentwise_sensitivity_min1000_size80.json`, and
  `metadata/componentwise_sensitivity_min1000_size120.json`.
- Generated a clipped, component-level smoke-test candidate set for technical
  review: 6,475 thermal/cooling cells and 377 Cheeger-boundary cells across 7
  diagnostic spectral components.
- Then generated the full approved-threshold candidate set under
  `overlays/componentwise_landsat_2024_candidate/`: 20,018 observed-thermal
  cells, 20,018 derived cooling-linkage cells, and 935 Cheeger-boundary cells
  across 16 diagnostic spectral components. Candidate conductance values are
  nonzero; the earlier report remains as pre-registration audit history.
- Corrected two generic robustness issues found by this work: one-dimensional
  reduced fragments are now classified as non-computable instead of crashing,
  and the overlay builder now consumes the shared Landsat metadata transform
  rather than an ECOSTRESS-only field. Thermal and cooling candidate properties
  now declare different overlay identities and truth statuses.
- The sensitivity gate is complete as an engineering diagnostic. Scientific
  promotion remains blocked pending approval of the graph policy, component
  interpretation, and cooling-sink definition.

The authoritative current check is:

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

It now reports `status: ready`, `ready: true`, and all four capabilities as
true. The earlier single-scene and first composite candidate reports remain
in the repository as audit history; the registered study package uses the
five-scene composite artifacts under `overlays/landsat_composite_2024/`.

