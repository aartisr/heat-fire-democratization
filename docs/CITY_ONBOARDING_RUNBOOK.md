# City onboarding runbook

This is the repository-wide, step-by-step procedure for adding a city safely.
It is written for New York City, but every step is city-agnostic and should be
reusable for Chicago, Los Angeles, Houston, or a future partner city.

The goal is not merely to make a city appear in a dropdown. The goal is to add
an auditable local evidence package without allowing missing data to become
silently borrowed data.

## Fast activation lane

Do not make users wait for a full scientific package before a city workspace
becomes useful. With identity, legal scope, and boundary GeoJSON supplied, run:

```bash
make validate-city-fast-path ONBOARD_CITY=<city-id>
```

An `activated` result means the city-scoped boundary workspace is available
inside the 30-minute SLO. It does not approve thermal, spectral, Action
Readiness, scenario, or full-study claims. Continue the evidence and review
steps below as asynchronous, resumable stages.

## 1. Understand the readiness states

Every city must remain in one of these states:

| State | Meaning | What the product may show |
| --- | --- | --- |
| `upload_first` | The city identity is supported, but local evidence is not complete. | City profile, onboarding instructions, neutral/empty evidence states. |
| `blocked` | A registered package has contract errors. | Error details and remediation steps; no full-study claims. |
| `ready` | The registered package passes all required checks. | Full study workflow, subject to documented limitations. |

Run the authoritative preflight at any time:

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The machine-readable form is:

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_onboarding.py \
  --city-id new-york-city --json
```

The API exposes the same decision at:

```text
GET /api/v1/cities/{city_id}/onboarding-contract
```

Do not promote a city based on a UI screenshot or on the presence of one file.

## 2. Create the onboarding record

Before collecting or processing data, write down the scope and owner:

- canonical city id, display name, aliases, region, and country;
- named data steward and technical owner;
- study-area scope: full city, boroughs, districts, or a bounded pilot;
- intended decisions and intended audience;
- target release/version and review date;
- privacy, licensing, and retention constraints;
- known exclusions, such as water, military land, private access, or missing neighborhoods.

For New York City, use `new-york-city` as the canonical id. `nyc` and
`new-york` are aliases, not separate cities.

## 3. Register the city in the shared catalog

Edit the single source of truth:

```text
data/city_catalog.json
```

Add or update:

- `id`
- `name`
- `region`
- `population`
- `baselineTempC` only when it is a documented planning baseline, not a fabricated observation
- `canopyCoverage` with its source or `Unknown`
- `planningCostMultiplier` with its benchmark source
- `defaultCrs`
- `expectedBounds`
- `aliases`
- `description`
- `requiresUploadedBoundary`
- `boundaryCandidates` if a repository boundary already exists
- optional `onboarding.jurisdictionOptions` when multiple legal geographies
  could plausibly be confused

Do not create a second city registry in application code. Python and TypeScript
load this catalog so all services resolve the same identity.

Validate it immediately:

```bash
make validate-city-catalog
```

Acceptance criteria:

- the id is unique;
- every alias is unique and resolves to the canonical id;
- bounds are `[minLongitude, minLatitude, maxLongitude, maxLatitude]`;
- the default CRS is explicit;
- a new city is `requiresUploadedBoundary: true` until its boundary passes validation.
- every jurisdiction option has a stable id, type, label, and explanation.

Do not use a district, metropolitan area, legacy boundary, corporation, or
ward as an alias for another legal geography. Configure the choices and
require an explicit selection instead.

Record the reviewed choice through the catalog-bound transaction. It replaces
only an unresolved `selection_required` record and refuses to overwrite a final
choice:

```bash
PYTHONPATH=. .venv/bin/python scripts/select_city_jurisdiction.py --help
```

## 4. Verify identity and no-fallback behavior

Before adding evidence, test that the city cannot inherit Boston data:

```bash
npm run test:server
PYTHONPATH=. .venv/bin/python -m pytest --strict-markers \
  tests/test_city_agnostic_contract.py tests/test_city_onboarding_contract.py -q
```

Check these behaviors manually or through API tests:

- `GET /api/v1/cities/{city_id}` returns the requested city;
- aliases resolve to the same city id;
- the map returns neutral/empty layers before local evidence exists;
- heat-sink analysis reports unavailable rather than returning Boston cells;
- address advice reports no spectral layer rather than inventing one;
- mitigation baselines identify the requested city and disclose missing evidence;
- omitted city input resolves to `custom`, never Boston.

## 5. Acquire and document the boundary

Choose the boundary deliberately. For New York City, decide whether the first
release covers the five-borough land boundary or a narrower named study area.
Do not use the rectangular expected bounds as the actual study boundary.

Record in a provenance note:

- publisher and dataset name;
- source URL or exact download/export command;
- retrieval date and source version;
- license and reuse terms;
- original CRS and geometry type;
- whether water is included or excluded;
- any repair, dissolve, simplify, or clipping operation.

Prepare the boundary as a WGS84 GeoJSON artifact for browser interchange. Keep
borough or administrative polygons separately when they are useful for context.
Use a projected CRS such as New York State Plane only for metric processing,
and record every conversion explicitly.

Boundary acceptance checks:

- valid `Feature` or non-empty `FeatureCollection`;
- numeric coordinates and plausible longitude/latitude order;
- geometry validity and no unexplained self-intersections;
- bounds inside the catalog envelope;
- no suspicious world-scale or rectangular geometry;
- intended islands, boroughs, and narrow connections are preserved;
- downstream cells can be clipped to the declared study area.

Keep machine-readable candidates quarantined and inspect them before review:

```bash
PYTHONPATH=. .venv/bin/python scripts/inspect_city_boundary_candidate.py \
  --city-id <city-id> --input <candidate.kml-or-geojson>
```

Before inspection, capture externally acquired bytes exactly once. Preserve
the publisher URL and a separate HTTPS page that evidences reuse terms. Supply
an independently obtained expected checksum whenever the publisher provides
one. The command refuses overwrite and emits a validated receipt:

```bash
PYTHONPATH=. .venv/bin/python scripts/capture_city_source.py --help
```

Then create `metadata/boundary_promotion.json`. Do not mark it `approved`
until source and derived hashes, the exact jurisdiction, authoritative
cross-check, license/reuse terms, CRS/transformation, topology/bounds/area, and
the three required reviews are complete. Validate without mutation:

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_boundary_promotion.py \
  --city-id <city-id>
```

For a locally preserved source, use the generic review-package builder rather
than manually synchronizing hashes and paths. It requires a ready jurisdiction
decision and an independently documented expected area. It creates a valid
`review_required` package with all decisions pending; it does not promote it.

```bash
PYTHONPATH=. .venv/bin/python scripts/prepare_city_boundary_review.py --help
```

Prefer `--source-receipt` after capture. This binds review provenance to the
captured artifact rather than asking a maintainer to repeat URLs and hashes.
Record each independent decision once; decisions cannot be overwritten:

```bash
PYTHONPATH=. .venv/bin/python scripts/record_city_boundary_review.py --help
PYTHONPATH=. .venv/bin/python scripts/finalize_city_boundary_promotion.py \
  --city-id <city-id>
```

After the three reviews are independently recorded as approved and the
promotion validator passes, register the package transactionally:

```bash
PYTHONPATH=. .venv/bin/python scripts/promote_city_boundary.py \
  --city-id <city-id> --registered-at YYYY-MM-DD --registered-by <reviewer>
```

Registration refuses overwrites. Runtime discovery additionally requires the
checksum-bound registration marker, so a stray or modified
`municipal_boundary.geojson` cannot activate a city.

After the boundary is ready, register it as a city artifact and rerun:

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The expected intermediate state may still be `upload_first`. That is correct.

Before fetching thermal scenes, create
`metadata/thermal_acquisition_plan.json`. Keep it `blocked_by_boundary` until
the boundary is promotion-eligible. When it moves to `research`, set a locally
reviewed date window and use a registered product adapter. Scene inventories
must remain non-promoted, city-scoped, and hashed; rank candidates by QA-valid
coverage inside the boundary rather than portal cloud-cover metadata.

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_thermal_acquisition_plan.py \
  --city-id <city-id>
```

When that plan reaches `research`, build the non-executing provider requests.
This step records exactly what would be sent to USGS STAC and NASA CMR; it does
not download, select, or promote a scene.

Activate the research state through the reviewed-window transaction rather
than editing `dateWindow` directly:

```bash
PYTHONPATH=. .venv/bin/python scripts/activate_city_thermal_research.py --help
```

```bash
PYTHONPATH=. .venv/bin/python scripts/build_city_thermal_inventory_requests.py \
  --city-id <city-id> \
  --output data/cities/<city-id>/thermal/inventory_requests.json
```

After inspecting those requests, fetch and register provider metadata through
the bounded transaction:

```bash
PYTHONPATH=. .venv/bin/python scripts/fetch_city_thermal_inventory.py \
  --city-id <city-id> --fetched-at YYYY-MM-DD
```

This command refuses unexpected candidates, endpoints, response shapes,
oversized responses, overwrites, and partial registration. It writes exact
provider responses and hashes, but does not promote any scene as an observed
thermal surface.

For ECOSTRESS independent-sensor validation, generate and validate a
checksum-bound selection, then download and process each observation time in a
separate directory. The commands resolve the registered inventory through the
city catalog; do not copy granule IDs into an ad hoc city script.

```bash
make plan-city-ecostress-acquisition CITY=<city-id> \
  OUTPUT=data/cities/<city-id>/metadata/ecostress_acquisition_selection.json
make validate-city-ecostress-acquisition CITY=<city-id> \
  SELECTION=data/cities/<city-id>/metadata/ecostress_acquisition_selection.json
make download-city-ecostress-assets CITY=<city-id> \
  SELECTION=data/cities/<city-id>/metadata/ecostress_acquisition_selection.json \
  OVERPASS_INDEX=0 OUTPUT=data/cities/<city-id>/thermal/ecostress-<date>
make process-city-ecostress-candidate CITY=<city-id> \
  RAW=data/cities/<city-id>/thermal/ecostress-<date>/raw \
  MANIFEST=data/cities/<city-id>/thermal/ecostress-<date>/download_manifest.json \
  OUTPUT=data/cities/<city-id>/thermal/ecostress-<date>/processed
```

Repeat the final two commands for each selected overpass. Never combine
different observation times in one candidate. Only after actual boundary
coverage and QA are measured should candidates enter sensor-alignment and
accountable review.

Capture interpretation context for the complete comparison window, then build
the shared review dossier. This context is explanatory only; never use it to
calibrate, fuse, or automatically approve a sensor.

```bash
make fetch-city-thermal-weather-context CITY=<city-id> \
  START=YYYYMMDD END=YYYYMMDD FETCHED_AT=<ISO-8601> \
  OUTPUT=data/cities/<city-id>/thermal/provider_responses/nasa-power-YYYYMMDD-YYYYMMDD.json
make prepare-city-independent-sensor-review CITY=<city-id>
make validate-city-independent-sensor-review CITY=<city-id>
```

The review must be completed by accountable reviewers in this order or in
parallel, without collapsing their responsibilities:

1. `technical_sensor_and_qa` — confirm sensor products, QA masking, coverage,
   alignment, and the preserved disagreements;
2. `local_climate_interpretation` — assess acquisition time, weather context,
   seasonality, and locally meaningful omissions;
3. `release_scope_and_limitations` — approve or reject the exact claims and
   limitations proposed for release.

Record a decision only when a named reviewer and its evidence exist:

```bash
make record-city-independent-sensor-review CITY=<city-id> \
  REVIEW_TYPE=<gate> DECISION=<approved|rejected> REVIEWER=<name> \
  REVIEWED_AT=YYYY-MM-DD EVIDENCE=<reference>
```

An approved dossier remains non-promoting. Continue to the explicit release
gate only after revalidation; rejected or unresolved disagreement remains in
the audit record.

Generate the deterministic reviewer packet rather than asking reviewers to
reconstruct evidence from raw JSON. It is a convenience artifact, not a
decision record:

```bash
make build-city-independent-sensor-review-packet CITY=<city-id>
make validate-city-independent-sensor-review-packet CITY=<city-id>
```

After candidate overlays, sensitivity, and geometry persistence exist, prepare
the next-stage handoff without changing the active map:

```bash
make build-city-scoped-spectral-preflight CITY=<city-id> \
  CANDIDATE_METADATA=<overlay_candidate_metadata.json> \
  SENSITIVITY_REPORT=<componentwise_graph_sensitivity.json> \
  PERSISTENCE_REPORT=<componentwise_partition_persistence.json> \
  OUTPUT=data/cities/<city-id>/metadata/scoped_spectral_preflight.json
make validate-city-scoped-spectral-preflight CITY=<city-id> \
  REPORT=data/cities/<city-id>/metadata/scoped_spectral_preflight.json
```

Treat `blocked_preconditions` as a successful, truthful preflight when its
machine checks pass and its accountable blockers are unresolved. Do not bypass
those blockers by copying candidate paths into the active manifest.

## 6. Build the evidence inventory

Create one machine-readable record for every input and derived layer. At a
minimum include:

```json
{
  "id": "city-layer-version",
  "cityId": "new-york-city",
  "name": "Human-readable layer name",
  "publisher": "Organization",
  "sourceUrl": "https://…",
  "retrievedAt": "YYYY-MM-DD",
  "observationPeriod": "YYYY or date range",
  "geography": "Declared spatial unit",
  "units": "Declared units",
  "crs": "EPSG:4326",
  "license": "Applicable terms",
  "processing": "Reproducible transformation summary",
  "truthStatus": "observed|published_index|derived|benchmark|illustrative",
  "limitations": ["What this layer cannot establish"]
}
```

Never label a graph-derived proxy as temperature, health risk, or measured
cooling. Preserve source geography and units instead of silently resampling
everything into a citywide score.

## 7. Acquire and validate required local layers

The first full-study package requires these evidence roles:

1. **Boundary** — the declared analysis scope.
2. **Thermal metadata/input** — source, date, units, resolution, QA rules, and coverage.
3. **Bottleneck overlay** — reproducible graph-derived transition/seam output.
4. **Cooling-access overlay** — reproducible access proxy with assumptions.
5. **Study guide/evidence note** — plain-language interpretation and limitations.

Recommended supporting layers include canopy/green space, cooling assets,
administrative boundaries, network data, and vulnerability context. They are
not interchangeable: a published vulnerability index remains a contextual
index, not the project’s own thermal measurement or causal outcome.

For each layer, verify:

- schema and required fields;
- CRS and units;
- spatial coverage and missingness;
- temporal compatibility;
- license and redistribution permission;
- reproducible transformation;
- checksum or version identifier;
- plain-language limitations.

## 8. Generate the spectral package

Use the existing city-agnostic pipeline and configuration. Do not add a new
`if city == ...` branch to a service. A city package must declare its artifacts
and scoring fields through the registries in:

```text
core/city_experience.py
```

The spectral triad is complete only when all three are present and compatible:

- boundary artifact;
- Cheeger/bottleneck artifact;
- cooling-access artifact.

Every thermal raster must also declare its exact `bounds_wgs84` as
`[minLongitude, minLatitude, maxLongitude, maxLatitude]`. The city catalog's
`expectedBounds` is only a broad validation envelope; it must never be used to
stretch or geolocate a raster.

Document, test, and freeze:

- graph node unit and spatial support;
- adjacency rule and distance metric;
- barrier and coastline treatment;
- heat-kernel horizon and bandwidth;
- corridor permeability and seam weights;
- Laplacian and Fiedler-vector convention;
- Cheeger cut definition;
- score normalization and threshold classes;
- missing-data and tie-handling rules;
- sensitivity checks for key parameters.

Distances must be calculated in a metric CRS or after explicit conversion to
meters. Do not calculate graph distances in longitude/latitude degrees.

## 9. Register artifacts and package metadata

Add city-specific `ArtifactSpec` entries and a `CityExperienceSpec`. Then add a
`BundledPackageSpec` only when the package is complete enough to validate.

Every declared artifact must:

- use a stable id;
- point to a repository-relative path;
- stay inside the repository boundary;
- exist on disk;
- match its declared kind;
- contain valid, non-empty content;
- have a provenance record;
- be included in the package artifact list.

Validate the package:

```bash
make validate-packages
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The package validator must reject missing files, unknown artifact ids, invalid
GeoJSON, missing study-guide attachment, and an incomplete spectral triad.

## 10. Add city documentation

Create the city-facing documentation only after the evidence inventory exists:

```text
docs/NYC_STUDY_GUIDE.md
docs/NYC_CLASSROOM_GUIDE.md        # optional
docs/sources/NYC_DATA_PROVENANCE.md
```

The study guide must explain:

- what each map color, boundary, cell, and outline means;
- whether a value is observed, published, derived, benchmark, or illustrative;
- how the spectral score is calculated in plain language;
- what the cooling-access proxy does and does not measure;
- dates, geography, resolution, and missingness;
- how to report an incorrect or unsafe interpretation;
- why the result is not a personal health-risk score or intervention guarantee.

## 11. Verify every service and UI surface

Exercise the city through both runtime paths:

```bash
make test-python
npm run test:server
make test-web
```

Verify these surfaces for the new city:

- city listing and city selector;
- city detail and readiness;
- onboarding/upload flow;
- map boundary and context layers;
- heat-sink/spectral analysis;
- thermal sources and provenance;
- address advice;
- mitigation lab and scenarios;
- exports and artifact downloads;
- run history and reproducibility records;
- empty, loading, error, and partial-package states;
- keyboard navigation, labels, contrast, and responsive layouts.

The UI must distinguish “no data yet” from “zero heat” and “low score.” A
missing layer must never render as a convincing blue, green, or orange result.

## 12. Run the complete release gate

Before requesting promotion to `ready`, run:

```bash
make quality
```

This includes:

- Python unit and integration tests;
- frontend tests;
- Node HTTP contract tests;
- shared city catalog validation;
- bundled package validation;
- onboarding contract validation;
- TypeScript checks and lint;
- contrast/accessibility token checks;
- dependency lockfile checks;
- performance budgets;
- documentation link checks;
- production build.

Also review the generated output for warnings. A successful exit code is
necessary but not sufficient when a warning indicates a missing asset, data
source, or runtime fallback.

## 13. Human and scientific review

Before promotion, obtain review from:

- the technical owner for reproducibility;
- a domain/data steward for source and geography correctness;
- a local partner or reviewer for interpretability and omissions;
- an accessibility reviewer for public usability;
- a privacy/licensing reviewer when sensitive or restricted data is involved.

Record decisions, requested changes, unresolved limitations, and the exact
package version reviewed. Do not promote based solely on automated tests.

## 14. Promote the city

Promotion is allowed only when the preflight reports:

```json
{
  "status": "ready",
  "ready": true,
  "capabilities": {
    "catalog": true,
    "boundary": true,
    "spectral": true,
    "thermal": true
  },
  "errors": []
}
```

Update the implementation status and release notes with:

- package/version identifier;
- data dates and sources;
- study-area scope;
- tests and quality-gate results;
- known limitations and excluded claims;
- rollback or correction procedure.

If any required evidence is absent, leave the city as `upload_first`. If a
registered artifact is wrong or incomplete, use `blocked` until corrected.

## 15. Rollback and correction

If a post-release issue is found:

1. mark the affected package or city capability as unavailable;
2. do not substitute Boston or another city’s data;
3. preserve the prior manifest and checksum for auditability;
4. correct or replace the artifact and provenance record;
5. rerun the onboarding contract and full quality gate;
6. record the correction in release notes and the city study guide;
7. request human review again when the correction changes interpretation.

## 16. New York City starting checklist

For the next integration, begin here:

- [ ] Confirm the five-borough or bounded-pilot scope.
- [ ] Confirm the data steward, technical owner, and local reviewer.
- [ ] Acquire and document the boundary source.
- [ ] Add/verify boundary GeoJSON and provenance metadata.
- [ ] Acquire thermal input and metadata.
- [ ] Acquire canopy/green-space context.
- [ ] Acquire cooling assets and operating/accessibility fields.
- [ ] Define network and cooling-access assumptions.
- [ ] Generate the spectral triad.
- [ ] Add NYC artifact and package registrations.
- [ ] Add NYC study guide and provenance note.
- [ ] Run focused tests and `make quality`.
- [ ] Review the preflight report for `ready` with no errors.
- [ ] Obtain human/data-steward review.
- [ ] Promote only the exact reviewed package version.

The existing [New York City onboarding plan](NEW_YORK_CITY_ONBOARDING_PLAN.md)
contains the research-specific source and scope discussion. This runbook is the
executable engineering and release procedure that must be followed for that
plan.
