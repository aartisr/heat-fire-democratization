# New York City Onboarding Plan

> **Current-state notice — 2026-12-03:** This is the original detailed design
> and review checklist. NYC has since been registered through the generic
> contract and is `ready_with_limitations`. For the authoritative current
> state, completed gates, remaining limitations, and verification commands use
> [NEW_YORK_CITY_REMAINING_WORK_PLAN.md](NEW_YORK_CITY_REMAINING_WORK_PLAN.md)
> and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). The unchecked
> checkboxes below are retained as design history and should not be read as a
> claim that NYC is still upload-first.

> **Purpose:** A complete, repository-specific plan for adding New York City as the next city in Urban Heat Democratization.
>
> **Historical truth at the time of drafting:** New York City was an
> upload-first preset and Boston was the only registered study. That statement
> is superseded by the current-state notice above and is retained only to
> explain why the staged plan was written.

## 1. Executive decision

New York City should be onboarded in three explicit releases rather than being marked “ready” as soon as a boundary is uploaded:

| Release | What users can do | Evidence status | Must not be claimed |
| --- | --- | --- | --- |
| **NYC-0: boundary-ready** | Open the city, inspect its boundary, create an onboarding record, and see readiness gaps | Geometry only | City heat pattern, cooling-access ranking, or intervention benefit |
| **NYC-1: exploratory evidence package** | Inspect registered thermal, canopy, health-context, cooling-asset, and network layers with provenance | Multiple local layers, not yet independently replicated | A complete NYC spectral study or causal heat-reduction result |
| **NYC-2: bundled study city** | Run the full Boston-like workflow: spectral graph, Cheeger seam, cooling-access, exports, study guide, package validation, and reproducible run history | Reviewed, clipped, documented, versioned package | Guaranteed cooling, individual risk, or procurement-ready benefit without local validation |

The recommended target is **NYC-2 for a defined study area and release version**, not an unbounded promise to model every possible NYC heat question. New York City is five boroughs, coastal, highly heterogeneous, and contains multiple administrative geographies. The package must state whether it covers the full land area of the five boroughs or a narrower partner-defined study area.

## 2. What the repository already provides

The codebase already contains most of the reusable scaffolding:

- `core/cities.py` registers `new-york-city` with:
  - expected bounds `(-74.35, 40.45, -73.65, 40.95)`;
  - default projected CRS `EPSG:2263`;
  - status as an upload-required city;
  - a planning-cost multiplier of `1.12`.
- `server/cityData.ts` contains the frontend-facing city catalog and aliases such as `nyc`, `new-york`, and `new-york-city`.
- `api/main.py` exposes city listing, city detail, onboarding, readiness, experience, spectral, and package-oriented routes.
- `core/city_experience.py` provides the authoritative Python-side `CityExperienceSpec`, `SpectralBundleSpec`, artifact registry, and bundled-package contracts.
- `server/heatSinkAnalysis.ts` serves the local Node implementation used by the local development wrapper.
- `api/main.py` serves the Python implementation used by the serverless/deployment path.
- `scripts/validate_city_packages.py` validates registered bundled packages and their artifacts.
- `docs/wiki/05-city-onboarding-and-partnership.md` defines the civic and evidence-readiness ladder.

This is a strong base, but it creates an important implementation requirement: **every city change must be checked against both the Python and Node paths**. A city that works only in one runtime is not onboarded.

## 3. Definition of done

New York City is ready to be called a bundled study city only when all of the following are true.

### 3.1 Identity and geography

- [ ] `new-york-city` is the canonical key everywhere.
- [ ] `nyc` and `new-york` resolve to `new-york-city` in Python and TypeScript.
- [ ] City name, region, population label, description, expected bounds, and CRS agree across the two registries.
- [ ] The boundary scope is explicit: full five-borough land boundary, or a named study area.
- [ ] The boundary is valid GeoJSON, uses WGS84 longitude/latitude for web interchange, and has a documented source and retrieval date.
- [ ] Water handling is explicit. If the primary boundary excludes water, retain that fact in metadata rather than treating it as a rendering defect.
- [ ] Boroughs and any study-area subdivisions are preserved as context layers rather than dissolved beyond recovery.

### 3.2 Evidence package

- [ ] Thermal input(s) have source, acquisition date, product, units, resolution, CRS, QA/cloud-mask rule, processing method, and coverage statistics.
- [ ] At least one reproducible green-space or canopy input is registered.
- [ ] Cooling-access assets or a documented cooling-access proxy are registered.
- [ ] Pedestrian/network assumptions are explicit if a street graph is used.
- [ ] Cheeger and cooling-access artifacts are generated from the same declared study boundary and compatible spatial support.
- [ ] Each artifact has a stable filename, source record, generation script or command, checksum, and limitations.

### 3.3 Mathematical and computational integrity

- [ ] The graph unit is documented: raster cell, street segment, intersection, parcel, or another declared unit.
- [ ] The graph CRS is metric or the pipeline explicitly converts distances to meters before weighting edges.
- [ ] Adjacency, barriers, distance threshold, kernel bandwidth, seam weighting, and normalization are recorded.
- [ ] The normalized Laplacian and Fiedler-vector convention are fixed and tested.
- [ ] Cheeger seam definitions are reproducible from the package inputs.
- [ ] Cooling-access scores are not silently confused with temperature, health risk, or lived access.
- [ ] The result is stable under documented parameter sensitivity checks.

### 3.4 Product and governance integrity

- [ ] The NYC study guide explains how to interpret every visible layer in plain language.
- [ ] The UI labels boundary-only, exploratory, and bundled-study readiness separately.
- [ ] A local reviewer or partner has inspected the preliminary outputs.
- [ ] A process exists for correcting missing places, unsafe routes, seasonal closure information, and interpretation errors.
- [ ] No personal health information, household-level vulnerability, or sensitive address data is bundled.
- [ ] The release notes state what NYC can support and what remains out of scope.

## 4. Recommended New York City package structure

Use names that mirror the Boston package while making the city key unmistakable:

```text
data/
├── nyc_boundary_precise.geojson
├── nyc_borough_boundaries.geojson
├── nyc_context_nta2020.geojson
├── nyc_context_community_districts.geojson
├── nyc_research_thermal_cells.geojson              # optional derived vector summary
├── nyc_research_cheeger_bottleneck.geojson
├── nyc_research_cooling_access_cells.geojson
├── nyc_cooling_assets.geojson
├── nyc_canopy_or_green_space.geojson                # or a raster registration
├── metadata/
│   ├── nyc_thermal_sources.json
│   ├── nyc_cooling_assets_metadata.json
│   └── nyc_package_manifest.json
└── thermal/
    └── nyc_*.npy or other explicitly supported derived arrays

docs/
├── NYC_STUDY_GUIDE.md
├── NYC_CLASSROOM_GUIDE.md                           # optional but recommended
└── sources/
    └── NYC_DATA_PROVENANCE.md
```

The repository should not commit large raw satellite scenes, credentials, private partner data, or unreviewed extracts. Store compact derived artifacts only when their generation path is reproducible and their provenance is preserved.

## 5. Geography and boundary work

### 5.1 Choose the boundary deliberately

The recommended initial scope is the **five-borough NYC land boundary**, with borough polygons retained as a separate context layer. Do not use a single rectangular bounding box as the city boundary. The existing expected envelope is only a validation guard; it is not the study geometry.

The NYC Open Data **Borough Boundaries** dataset is a reasonable official starting point because it describes borough boundaries and explicitly excludes water areas. Confirm the current download format, license, schema, update date, and geometry before incorporating it. See the [NYC Open Data Borough Boundaries record](https://data.cityofnewyork.us/City-Government/Borough-Boundaries/yqww-f9f3).

### 5.2 Normalize the boundary

The boundary preparation pipeline should:

1. Download the source through a reproducible script or record the exact manual export URL.
2. Preserve the unmodified source outside the derived package or in a clearly labelled source archive.
3. Reproject to WGS84 (`EPSG:4326`) for GeoJSON interchange.
4. Validate geometry with a trusted geometry library.
5. Repair only documented validity issues; never silently buffer or simplify away neighborhoods, islands, or narrow connections.
6. Dissolve boroughs into a city outline only for the city boundary artifact.
7. Preserve borough polygons separately for orientation and quality checks.
8. Record feature count, area, bounding box, CRS, geometry validity, and excluded-water behavior.
9. Check that every downstream cell centroid and overlay feature falls within the intended analysis scope.

### 5.3 CRS policy

Use `EPSG:2263` or another appropriate New York State Plane projected CRS for metric processing only after confirming the pipeline’s axis order and units. Use `EPSG:4326` for browser-facing GeoJSON. Every conversion must be explicit in metadata.

Do not calculate graph distances directly in degrees. The NYC profile already identifies `EPSG:2263` as its default projected CRS; the onboarding implementation must make that setting real in the processing pipeline rather than leaving it as catalog text.

### 5.4 Boundary acceptance tests

The boundary gate should fail if:

- no features are present;
- coordinates are missing or not numeric;
- the geometry is outside the NYC expected envelope;
- longitude and latitude are reversed;
- the geometry has an invalid or self-intersecting ring that changes the study area;
- the boundary is suspiciously rectangular or has a world-scale extent;
- the dissolved city geometry does not contain the borough context features;
- downstream cells fall outside the declared study scope without an explicit reason.

## 6. Build the NYC evidence inventory before computing anything

Create a machine-readable inventory with one record per input. At minimum:

```json
{
  "id": "nyc-hvi-2023",
  "cityId": "new-york-city",
  "name": "NYC Heat Vulnerability Index",
  "publisher": "NYC Department of Health and Mental Hygiene",
  "sourceUrl": "https://a816-dohbesp.nyc.gov/IndicatorPublic/data-features/hvi/",
  "retrievedAt": "YYYY-MM-DD",
  "observationPeriod": "2023",
  "geography": "NTA2020 or CDTA, as supplied by the source",
  "units": "ordinal score 1-5",
  "crs": "source-declared CRS",
  "license": "record the applicable terms",
  "processing": "download, schema validation, CRS normalization, clip/join documentation",
  "truthStatus": "observed_or_published_index",
  "limitations": [
    "neighborhood-level index, not a cell-level temperature measurement",
    "not an individual risk score",
    "not a causal intervention effect"
  ]
}
```

Every input should answer: who made it, when, at what spatial unit, using which variables, under what license, and what it cannot establish.

## 7. Recommended NYC data layers

The following are candidate inputs, not automatic approvals. Each must be downloaded, versioned, validated, and reviewed against the actual release being used.

### 7.1 Thermal observations

Choose a primary thermal product and keep the first release narrow and reproducible. A practical starting design is:

- one or more cloud-screened Landsat surface-temperature scenes for a declared summer period;
- ECOSTRESS as a complementary observation source where coverage and quality permit;
- scene-level metadata rather than a single citywide “temperature” number;
- a source-date table so users can see temporal mismatch;
- a coverage mask and missing-data report;
- a clear distinction between land-surface temperature and near-surface air temperature.

The NYC Environment & Health Data Portal describes its HVI as incorporating surface temperature, green space, air-conditioning access, income, and other social factors. That published index can be a contextual layer, but it must not be relabelled as the project’s own calibrated thermal measurement. See the [NYC HVI description](https://a816-dohbesp.nyc.gov/IndicatorPublic/data-features/hvi/) and the [data index](https://a816-dohbesp.nyc.gov/IndicatorPublic/data-explorer/data-index/).

### 7.2 Heat vulnerability and health context

The NYC HVI is useful for context and comparison because it is an official neighborhood-level index. Register it separately from the graph-derived potential layer. Preserve its original geography and ordinal scale. Do not multiply it into the spectral score without a documented model decision, sensitivity analysis, and governance review.

The HVI page states that the score is neighborhood-level, ranges from 1 to 5, and should not be read as individual risk. The NYC package must carry those limits into the map legend and study guide.

### 7.3 Canopy and green space

Possible inputs include:

- NYC urban forest or tree-canopy products;
- street-tree inventories;
- land-cover or green-space layers;
- park and open-space polygons;
- shade-relevant built-environment context where legally and technically appropriate.

The 2026 NYC Urban Forest Plan reports citywide and borough-level canopy trends and describes canopy distribution as unequal. Use the report as contextual evidence and obtain the underlying machine-readable data or an approved derivation before treating it as a cell-level overlay. See the [NYC Urban Forest Plan source](https://www.nyc.gov/assets/climate/downloads/pdfs/NYC-Urban-Forest-Plan-2026.pdf).

### 7.4 Cooling assets and services

Cooling access must be more than a point layer if the product will make access-related claims. Start with official inventories such as:

- Cool It! cooling sites;
- drinking fountains;
- spray showers;
- cooling centers or other officially designated relief locations;
- public libraries, parks, or indoor resources only when the source establishes relevant access conditions.

The NYC Comptroller’s resilience page links the official Cool It! sites, drinking fountains, and spray-showers datasets. These should be treated as service inventories with date, season, hours, eligibility, accessibility, and maintenance fields—not as proof that a resident can safely reach or use a location. See the [NYC resilience data references](https://comptroller.nyc.gov/services/for-the-public/nyc-climate-dashboard/resiliency/).

For a serious cooling-access model, add:

- walking-network distance or travel time;
- slope or barrier treatment where relevant;
- crossing and sidewalk assumptions;
- operating hours and seasonal availability;
- accessibility information;
- an uncertainty flag for stale or incomplete service data.

### 7.5 Administrative and demographic context

Retain, but do not conflate, the geography needed to interpret results:

- boroughs;
- community districts;
- NTA2020 or CDTA geography used by the HVI;
- Census or ACS variables only at an appropriate aggregate geography;
- public-housing, school, senior, disability, or language-access context only when the source and use are justified.

Avoid publishing household-level or person-level information. The platform is a public-interest planning tool, not an individual heat-risk scoring system.

## 8. Generate the two core spectral artifacts

The current Boston experience expects a boundary, a Cheeger bottleneck overlay, and cooling-access cells. NYC should produce the same conceptual triad while documenting all city-specific choices.

### 8.1 Cooling-access cells

Choose a cell system appropriate for NYC’s scale and data resolution. Options include:

- a regular projected grid for a raster-first study;
- street-network units for a route-first study;
- a hybrid where thermal cells are related to a pedestrian graph through explicit spatial joins.

The first NYC release should prefer a reproducible grid or network unit over an opaque mixed unit. For each cell, retain at least:

```text
cell_id
geometry
centroid_lng
centroid_lat
cooling_access_score or declared proxy
cooling_access_class
cooling_sink
street_intervention_signal, if used
source dates and coverage flags
```

The output must make clear whether a high constraint means fewer mapped cooling assets, longer modeled walking distance, lower canopy, higher thermal surface signal, or a weighted combination. “Cooling access” cannot be a label whose formula is hidden.

### 8.2 Cheeger bottleneck overlay

Build the graph from the declared cell/network units, then record:

- node and edge counts;
- edge-weight formula;
- distance bandwidth and cutoff;
- barrier or cross-borough treatment;
- connected components before and after cleaning;
- normalized Laplacian convention;
- Fiedler-vector sign convention, recognizing that sign itself is arbitrary;
- cut-selection rule;
- conductance values and threshold policy;
- `cheeger_side`, `cheeger_boundary`, `cheeger_fiedler`, and `cheeger_priority` fields;
- the exact command or script used to generate the GeoJSON.

The overlay is a structural graph signal. It is not automatically a heat corridor, a dangerous neighborhood, a health-risk map, or a proof that cooling will physically diffuse along the graph.

### 8.3 Join and consistency checks

Before registration:

- every cooling-access cell has one stable `cell_id`;
- bottleneck attributes join to the intended cells without duplicate or missing keys;
- centroids are distinct and fall inside the intended boundary;
- both overlays use compatible geometry and CRS;
- no score is silently defaulted because a source field was missing;
- score ranges and class labels are documented;
- a sample of cells is manually inspected in a GIS viewer;
- a citywide count and borough-level count are recorded.

## 9. Register NYC in every application layer

### 9.1 Python city registry

`core/cities.py` already contains the NYC profile. Confirm and, if needed, update:

- canonical key and aliases;
- region and population display values;
- `default_crs`;
- expected bounds;
- `boundary_candidates` if a committed boundary is added;
- `requires_uploaded_boundary` to `False` only after the boundary is reviewed and committed;
- descriptive notes that match actual readiness.

Do not set `requires_uploaded_boundary=False` merely because a file exists. It should change only when the boundary passes geometry and provenance review.

### 9.2 Python experience and package registry

In `core/city_experience.py`:

1. Add NYC artifact specifications to `CITY_ARTIFACTS`.
2. Add an NYC `CityExperienceSpec` only when the required artifacts exist.
3. Add an NYC `SpectralBundleSpec` with the exact property keys used by the NYC GeoJSONs.
4. Add a `BundledPackageSpec` such as `nyc-research`.
5. Add a study-guide artifact and, if useful, an NYC classroom package.
6. Add export and run-seed artifact IDs.
7. Use the actual source field names rather than assuming Boston’s `cheeger_priority`, `cooling_access_score`, or class keys.

A useful pattern is:

```python
"new-york-city": CityExperienceSpec(
    city_id="new-york-city",
    summary="New York City is a bundled study package with versioned city boundary and local heat-evidence artifacts.",
    readiness_label="Bundled study city",
    default_run_scenario="NYC guided study run",
    default_package_id="nyc-research",
    export_artifact_ids=(...),
    run_seed_artifact_ids=(...),
    study_guide_artifact_id="nyc-study-guide",
    spectral_bundle=SpectralBundleSpec(
        boundary_artifact_id="nyc-boundary-precise",
        bottleneck_artifact_id="nyc-cheeger-bottleneck",
        cooling_artifact_id="nyc-low-cooling-access",
        bottleneck_score_key="nyc_cheeger_priority",
        bottleneck_score_class_key="nyc_cheeger_priority_class",
        cooling_score_key="nyc_cooling_access_score",
        cooling_score_class_key="nyc_cooling_access_class",
    ),
),
```

The field names above are a template, not a demand to use those names. The final names must match the generated files and metadata.

### 9.3 TypeScript city registry

In `server/cityData.ts`:

- add NYC artifacts to `CITY_ARTIFACTS.new-york-city`;
- ensure the seed profile matches the Python profile;
- keep aliases consistent;
- update artifact discovery and city-experience payload logic so NYC does not inherit Boston-only assumptions;
- remove any `cityId === "boston"` branch that should instead read the city’s registered spectral bundle.

In `server/heatSinkAnalysis.ts`:

- replace Boston-specific cache names and loaders with a city-keyed artifact loader;
- resolve the city boundary, cooling-access cells, and bottleneck overlay from the registered city package;
- cache per city and invalidate safely if runtime artifacts change;
- return a truthful unavailable response for a city missing a required bundle;
- keep the response schema identical across Boston and NYC;
- test both cities through the local Node route.

This step is essential. Adding only the Python `CityExperienceSpec` will make deployment look correct while the local development route remains Boston-only.

### 9.4 Frontend assumptions

Audit the frontend for Boston literals:

- `Boston` in headings, subtitles, aria labels, export filenames, and explanatory prose;
- hard-coded `cityId: "boston"` in route links and query functions;
- default map centroids or fallback coordinates;
- thresholds that assume Boston’s score distribution;
- tooltip text that calls a proxy a temperature forecast;
- study guides and artifact links that assume Boston filenames.

The heat-sink component should accept a city ID or city experience rather than embedding Boston as a permanent constant. If the solution-suite tool remains Boston-specific for a transitional release, the UI must say so clearly instead of presenting an NYC button that loads Boston data.

## 10. Metadata and provenance contract

Create `data/metadata/nyc_package_manifest.json` with:

- package ID and version;
- city ID and study-area name;
- boundary source, license, retrieval date, and checksum;
- each input artifact and checksum;
- source acquisition dates;
- processing software versions and repository commit;
- CRS and axis-order policy;
- grid size or network unit;
- graph parameters;
- thermal QA rules;
- missing-data percentages;
- known limitations;
- review status and reviewers;
- release decision.

Example top-level shape:

```json
{
  "packageId": "nyc-research",
  "cityId": "new-york-city",
  "version": "0.1.0",
  "studyArea": "New York City five-borough land boundary",
  "status": "exploratory",
  "crs": {
    "processing": "EPSG:2263",
    "web": "EPSG:4326"
  },
  "artifacts": [],
  "methods": {
    "graphUnit": "declared cell or network unit",
    "adjacency": "declared rule",
    "distanceMetric": "meters",
    "laplacian": "normalized symmetric Laplacian",
    "thermalKernel": "declared discrete approximation"
  },
  "review": {
    "technical": "pending",
    "localInterpretation": "pending",
    "releaseDecision": "exploratory only"
  }
}
```

## 11. API and UI onboarding behavior

### Boundary-only behavior

After `POST /api/v1/cities/onboard` with an uploaded valid boundary:

- the city should become `Ready` for boundary orientation;
- the response should include `boundary_available=true`;
- readiness should still say that spectral, thermal, bottleneck, cooling-access, and cost layers are not registered;
- the city map should not imply that NYC has Boston’s analysis artifacts.

### Bundled behavior

After the NYC package is registered:

- `GET /api/v1/city-experiences` should expose NYC’s readiness label and spectral availability;
- `GET /api/v1/city-experiences/new-york-city` should resolve the NYC artifact IDs;
- `GET /api/v1/cities/new-york-city/readiness` should report each layer separately;
- `GET /api/v1/cities/new-york-city/spectral` should return the registered overlays and counts;
- `GET /api/v1/heat-sink-analysis?cityId=new-york-city` should return the same response contract as Boston;
- missing or partial artifacts should produce an explicit unavailable/partial state rather than a 500 or Boston fallback;
- exports should contain NYC names, source metadata, and package version.

### Error cases to test

- unknown city alias;
- NYC boundary missing;
- malformed GeoJSON;
- valid geometry outside the NYC envelope;
- package registered but one artifact missing;
- duplicate cell IDs;
- no cooling-access cells after clipping;
- invalid CRS metadata;
- a route requested for NYC while only Boston is bundled;
- stale browser cache or service worker loading an older artifact manifest.

## 12. Validation and test plan

### 12.1 Static checks

```bash
python -m py_compile api/main.py core/cities.py core/city_experience.py
npm run lint
git diff --check
```

### 12.2 Python contract checks

Add tests covering:

- NYC alias normalization;
- expected bounds and CRS;
- boundary validation;
- city experience resolution;
- artifact path resolution;
- package validation failure when a declared artifact is missing;
- package validation success for the complete NYC triad;
- spectral endpoint response shape;
- distinct cell IDs and centroids;
- no Boston artifact paths in an NYC response.

Use ASGI transport or the repository’s existing API test fixtures rather than relying only on a live server.

### 12.3 TypeScript and local Node checks

Add tests for:

- `normalizeCityKey("nyc")` and `normalizeCityKey("New York")`;
- local heat-sink route with `cityId=new-york-city`;
- city-keyed artifact resolution;
- unavailable response when the NYC spectral package is incomplete;
- frontend city experience selection;
- exports containing `new-york-city` rather than `boston`.

### 12.4 Package validation

Run:

```bash
make validate-packages
```

Extend the package validator if it currently validates only the existing Boston package. A valid NYC package should check at least:

- artifact IDs registered;
- files present;
- GeoJSON features present;
- boundary/bottleneck/cooling triad attached;
- study guide attached;
- metadata manifest present;
- score keys declared;
- package city ID matches all artifact records.

### 12.5 Visual and accessibility QA

For both desktop and mobile:

- inspect city boundary and borough context;
- verify cells are spatially distributed and not collapsed into one point;
- click at least one cell in every borough;
- verify tooltip/inspector city name and cell ID;
- verify color ramps have sufficient contrast;
- verify keyboard focus can inspect cells;
- verify no tooltip obscures the cell grid;
- verify empty, loading, partial, and unavailable states;
- verify exports download with NYC filenames;
- verify the map never silently falls back to Boston.

## 13. Scientific review gates

Do not publish an NYC “priority map” until a reviewer can answer:

1. What exactly is a node or cell in this NYC graph?
2. Which observation dates and spatial resolutions feed the score?
3. How are islands, water, bridges, tunnels, parks, and disconnected street areas handled?
4. Does the graph represent physical adjacency, walking access, cooling-service access, or a deliberately limited proxy?
5. What changes when the grid size, distance bandwidth, seam permeability, or threshold changes?
6. Do major patterns survive reasonable parameter perturbations?
7. Are the HVI, thermal, canopy, and graph layers being kept conceptually separate?
8. What local observations would falsify or revise the interpretation?
9. Which claims are observational, derived, benchmark-only, or planning proxies?
10. Who reviewed the output and who has authority to correct it?

The result should be released as an exploratory planning signal until independent replication, local interpretation, and outcome evaluation justify stronger language.

## 14. Civic partnership and public-interest safeguards

Technical completion is not civic readiness. Before an NYC public release:

- identify a local steward responsible for data updates and corrections;
- include community organizations from multiple boroughs and language communities;
- ask residents to identify missing shade, cooling, crossing, maintenance, and access conditions;
- document how disagreements with the model will be recorded and resolved;
- provide a plain-language guide and accessible map interaction;
- avoid ranking communities as inherently vulnerable or deficient;
- avoid publishing sensitive locations or individual-level data;
- explain that cooling assets may be closed, crowded, inaccessible, seasonal, or unavailable at the time of need;
- publish an update cadence and retirement policy for stale layers.

The NYC HVI itself cautions that a low neighborhood score does not mean no risk and that the index is not an individual risk score. The platform should preserve that discipline rather than presenting an index or graph score as a verdict.

## 15. Suggested implementation sequence

### Phase A — boundary-ready NYC

1. Confirm scope and partner owner.
2. Download and validate official borough boundaries.
3. Produce `nyc_boundary_precise.geojson` and borough context layer.
4. Update boundary metadata and tests.
5. Verify `/cities/new-york-city` in both local and deployed API paths.
6. Keep status as upload-first or boundary-ready until review is complete.

### Phase B — evidence inventory

1. Register thermal source candidates.
2. Register NYC HVI as a separate contextual index.
3. Register canopy/green-space evidence.
4. Register Cool It! and related cooling assets.
5. Register network and administrative context.
6. Create `NYC_DATA_PROVENANCE.md` and the package manifest.
7. Run coverage, CRS, date, license, and missingness audits.

### Phase C — deterministic derived artifacts

1. Freeze the study boundary and graph unit.
2. Build cooling-access cells.
3. Build the graph and compute Laplacian/Fiedler products.
4. Derive Cheeger seam candidates.
5. Generate the bottleneck and cooling-access GeoJSONs.
6. Attach source hashes and generation records.
7. Run sensitivity and join checks.

### Phase D — application registration

1. Register artifacts in `core/city_experience.py`.
2. Register matching artifacts in `server/cityData.ts`.
3. Make the Node heat-sink route city-package driven.
4. Add the NYC package and study guide.
5. Remove Boston-specific UI assumptions.
6. Add Python and TypeScript endpoint tests.
7. Run package validation, build, lint, and end-to-end checks.

### Phase E — review and release

1. Conduct technical review.
2. Conduct local interpretation review.
3. Run accessibility and usability review.
4. Publish as exploratory first.
5. Record known limitations and update cadence.
6. Upgrade readiness only when the evidence and governance gates are met.

## 16. Final NYC release checklist

### Repository

- [ ] `data/nyc_boundary_precise.geojson`
- [ ] `data/nyc_borough_boundaries.geojson`
- [ ] `data/nyc_research_cheeger_bottleneck.geojson`
- [ ] `data/nyc_research_cooling_access_cells.geojson`
- [ ] `data/metadata/nyc_package_manifest.json`
- [ ] thermal metadata and source records
- [ ] `docs/NYC_STUDY_GUIDE.md`
- [ ] artifact registry entries
- [ ] Python city-experience entry
- [ ] TypeScript city-data entry
- [ ] city-keyed Node heat-sink loader

### API

- [ ] city list and alias behavior
- [ ] city experience behavior
- [ ] readiness behavior
- [ ] spectral behavior
- [ ] heat-sink behavior
- [ ] partial-package behavior
- [ ] no Boston fallback

### Science

- [ ] CRS and distance policy
- [ ] source dates and QA
- [ ] graph definition
- [ ] Laplacian/Fiedler convention
- [ ] Cheeger cut policy
- [ ] cooling-access definition
- [ ] sensitivity analysis
- [ ] limitations and interpretation rules

### Public release

- [ ] local partner review
- [ ] accessibility review
- [ ] language and plain-language guide
- [ ] correction process
- [ ] privacy and licensing review
- [ ] update and retirement schedule
- [ ] release label: boundary-ready, exploratory, or bundled study

## 17. The practical standard

The strongest NYC onboarding is not the one that produces a map fastest. It is the one that lets a resident, researcher, planner, or reviewer answer five questions without guessing:

1. What data did this map use?
2. What mathematical operation produced this pattern?
3. What does the pattern mean in ordinary language?
4. What does it not mean?
5. What local evidence or decision should come next?

If the package cannot answer those questions, it should remain an onboarding or exploratory package, regardless of how polished its visual output appears.

## Repository references

- [City onboarding and partnership](wiki/05-city-onboarding-and-partnership.md)
- [Boston study guide](BOSTON_STUDY_GUIDE.md)
- [Implementation status](IMPLEMENTATION_STATUS.md)
- [Technical reference](wiki/07-technical-reference.md)
- [Evidence and responsible use](wiki/04-evidence-and-responsible-use.md)
- [Repeatability and real-world validation](wiki/10-repeatability-and-real-world-validation.md)
- [Data directory guide](../data/README.md)
- [Python city registry](../core/cities.py)
- [Python city experience registry](../core/city_experience.py)
- [TypeScript city registry](../server/cityData.ts)
- [Package validator](../scripts/validate_city_packages.py)
