# City onboarding runbook

This is the repository-wide, step-by-step procedure for adding a city safely.
It is written for New York City, but every step is city-agnostic and should be
reusable for Chicago, Los Angeles, Houston, or a future partner city.

The goal is not merely to make a city appear in a dropdown. The goal is to add
an auditable local evidence package without allowing missing data to become
silently borrowed data.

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

After the boundary is ready, register it as a city artifact and rerun:

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The expected intermediate state may still be `upload_first`. That is correct.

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
