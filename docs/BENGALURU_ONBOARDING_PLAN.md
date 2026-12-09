# Bengaluru onboarding plan

Implementation progress is tracked separately in
[`BENGALURU_ONBOARDING_PROGRESS.md`](BENGALURU_ONBOARDING_PROGRESS.md).

## Purpose and current status

This plan defines a reusable, evidence-gated path for onboarding Bengaluru,
capital city of Karnataka, through the same architecture used by Boston, New
York City, Chicago, Los Angeles, Houston, and London.

Bengaluru has a **thermal-only release**: its reviewed Greater Bengaluru Area
boundary and one checksum-bound Landsat land-surface-temperature observation
are registered and visible. Independent ECOSTRESS comparison and component-
scoped spectral/action candidates remain review evidence only. No spectral,
cooling-access, or Action Readiness candidate is active, and no result should
be inferred from another city or from a generic Karnataka, Bengaluru Urban
district, or metro outline.

The first release decision is jurisdictional. As verified against Government
of Karnataka sources on 2026-12-08, Bengaluru's current governance model
includes the Greater Bengaluru Authority and five city corporations;
the legacy BBMP boundary must not be silently treated as the current Greater
Bengaluru study boundary. The initial package should target **Greater
Bengaluru Area** only if an authoritative, versioned government boundary is
available. The City Corporations, Bengaluru Urban district, Bengaluru
Metropolitan Area, and individual wards remain distinct scopes.

The desired result is a package that is:

- backed by an authoritative Karnataka or Government of India source;
- explicit about Greater Bengaluru versus corporation, district, metro, and
  ward scope;
- reproducible across the source CRS and browser WGS84 representation;
- driven by one canonical map manifest;
- validated by the shared Python and Node contracts;
- visible through the same UI from upload through release; and
- honest about coverage, component structure, uncertainty, and review status.

## Delivery tracker

| Stage | State | Repository outcome | Exit gate |
| --- | --- | --- | --- |
| 0. Identity and safe discovery | Implemented | Canonical `bengaluru` catalog record, aliases, nullable unverified baseline, and upload-first UI/API state | Catalog, alias, onboarding, and no-fallback tests pass |
| 1. Jurisdiction decision | Implemented and approved | Greater Bengaluru Area is selected through the shared fail-closed jurisdiction contract and tied to authoritative references | Completed |
| 2. Boundary provenance | Implemented and registered | Source receipts, legal cross-checks, geometry QA, three approvals, atomic promotion, canonical checksum registration, and Python/Node runtime parity pass | Completed |
| 3. Thermal evidence | Thermal-only release | Reviewed Landsat observation is promoted; temporal Landsat replication passed; two ECOSTRESS observations remain independent review evidence | Completed for thermal inspection; mandatory limits remain |
| 4. Derived review layers | Candidate handoff prepared | Component-wise thermal, cooling, Fiedler, Cheeger, and Action Readiness candidates pass machine validation but remain non-promoted | Independent review and accountable sensitivity/scope decisions pass |
| 5. Promotion | Blocked preconditions | Checksum-bound scoped spectral preflight identifies every artifact and remaining decision without editing the active manifest | Independent review, sensitivity interpretation, scoped release review, deployment parity, and explicit release transaction pass |

The stage states are contract outcomes, not percentages. A later stage cannot
activate merely because files exist; its predecessor gates and the shared
onboarding validators must pass.

## Design principles

### Canonical identity before data

Use the stable canonical ID `bengaluru`. Registered aliases are `bangalore`
and `bengaluru-india`. Do not use `bengaluru-urban` or `bbmp` as aliases for a
Greater Bengaluru package; BBMP and Greater Bengaluru are not interchangeable
scopes, and Bengaluru Urban names a district rather than the canonical city
workspace.

### One source of truth

Once a package exists,
`data/cities/bengaluru/metadata/map_layers.json` is the runtime source of truth
for boundary and active layer paths. The city catalog defines identity and
geographic envelope. The artifact catalog inventories registered files. The
map renderer, API, onboarding contract, lazy loader, and evidence ledger all
consume the same manifest.

### Configuration over branching

Bengaluru-specific work should add catalog metadata, provenance, manifests,
and validated assets. It must not add Bengaluru branches to the shared map
renderer, upload flow, readiness logic, or truth-status components.

### Jurisdiction and CRS are explicit

Government and GIS sources may use a projected Indian or local CRS, while
browser GeoJSON normally uses WGS84 longitude/latitude (`EPSG:4326`). Preserve
the source CRS, record the transformation, validate the transformed geometry,
and never silently substitute a CRS.

### Evidence states are explicit

Every layer must declare whether it is observed, observed-derived, derived,
estimated, illustrative, or synthetic fixture data. A technically validated
candidate is encouraging evidence for scoped investigation, not automatically
a citywide causal conclusion or an approved intervention.

### Fail closed and never cross jurisdictions

Missing, malformed, out-of-bounds, stale, or jurisdictionally ambiguous data
must produce a visible blocked or partial state. The system must never fall
back to another city, use Bengaluru Urban district for Greater Bengaluru, or
silently replace a current corporation boundary with a legacy BBMP boundary.

### Reproducibility and deterministic output

The same source checksum, processing version, parameters, and manifest must
produce the same feature IDs, geometry, score fields, counts, and readiness
state. Any source or method change must invalidate the relevant cache.

## Target package structure

Bengaluru should use the same directory convention as the other cities.

```text
data/cities/bengaluru/
├── boundary/
│   └── municipal_boundary.geojson       # promoted declared jurisdiction
├── context/
│   └── ...                              # published context, if used
├── guides/
│   └── study_guide.md
├── metadata/
│   ├── map_layers.json                  # canonical runtime contract
│   ├── source_manifest.json             # publisher, URL, date, license, hashes
│   ├── boundary_provenance.json         # scope, CRS, QA, transformation
│   ├── thermal_sources.json             # thermal source metadata
│   ├── graph_readiness.json             # coverage and components
│   └── ui_upload_manifest.json          # UI registration state, when applicable
├── overlays/
│   ├── cheeger_bottleneck.geojson
│   ├── cooling_access.geojson
│   ├── fiedler_partition.geojson        # optional, if produced
│   └── action_readiness.geojson         # explicit or deterministic derivation
├── sources/
│   └── ...                              # immutable source-preserved downloads
└── thermal/
    ├── inventory/
    └── processed/                       # reproducible registered outputs
```

Candidate outputs belong under an explicit run directory such as
`overlays/landsat_summer_2024_componentwise_candidate/`. Candidate metadata
must include `outputsPromoted: false`, source checksums, processing parameters,
coverage, component counts, and interpretation limitations.

## User journey: zero to complete

The ordinary user should be able to complete onboarding through the UI. A
shell, path string, or manual database edit is not required.

### Bengaluru-0: discover

- Bengaluru appears only after the catalog identity is added.
- The card says **Needs local data** and identifies the selected scope, such
  as **Greater Bengaluru Area**.
- The card warns that the five city corporations, BBMP legacy boundary,
  Bengaluru Urban district, metro area, and wards are separate scopes.
- No map evidence is displayed until a validated boundary is available.

### Bengaluru-1: choose and validate jurisdiction

- The user selects Bengaluru and chooses **Start onboarding**.
- The UI requires the user to confirm the target jurisdiction before upload.
- The upload accepts GeoJSON `Feature` or `FeatureCollection`.
- The preview displays geometry type, feature count, coordinate extent, CRS
  declaration, source date, and jurisdiction notes.
- The server validates that the geometry matches the declared scope and is not
  merely one corporation, BBMP, Bengaluru Urban district, or a metro outline.

### Bengaluru-2: register boundary provenance

- Record the issuing authority, direct source URL, gazette or dataset version,
  retrieval date, license, source CRS, transformation details, checksum,
  feature count, and expected bounds.
- Preserve the source download under `sources/` and a browser-ready WGS84 copy
  under `boundary/`.
- Show the boundary on the map before accepting thermal or derived layers.

### Bengaluru-3: register evidence package

- Register the source manifest and artifact inventory.
- Display source roles, generation method, processing version, checksums,
  limitations, and declared study scope.
- Treat package registration as traceability, not scientific validation.

### Bengaluru-4: register thermal evidence

- Register a source-backed thermal inventory or processed surface.
- Display sensor/product, acquisition dates, QA/cloud mask, resolution, units,
  CRS, coverage fraction, missing-data behavior, and processing version.
- Label land-surface temperature as land-surface temperature; never label it
  air temperature, personal exposure, health risk, or live telemetry.

### Bengaluru-5: register spectral and cooling layers

- Register or reproducibly generate Cheeger, cooling-access, and optional
  Fiedler partition layers from the same declared study scope.
- Preserve stable cell IDs and component IDs.
- Keep a full Fiedler partition distinct from the smaller Cheeger boundary seam.
- If thermal coverage is disconnected, analyze components separately unless an
  approved gap-treatment policy exists.

### Bengaluru-6: register action readiness

- Prefer a source-backed action-readiness layer when available.
- Otherwise derive it only from aligned graph-cell temperature and
  cooling-access layers using the shared documented formula.
- Present it as an evidence-linked investigation signal, not a project site,
  engineering design, procurement decision, or impact forecast.

### Bengaluru-7: validate and release

- Re-run the shared onboarding contract.
- Validate all manifest paths and deployment assets.
- Compare Python and Node map payloads.
- Verify UI refresh, lazy-load, error, and no-fallback behavior.
- Report **Validated for scoped review** only when the declared scoped gates
  pass. Report **Ready for full study** or **Promoted citywide analysis** only
  after stronger scientific and domain-review gates pass.

## Canonical contracts

### Catalog entry

The initial catalog entry should be conservative and contain no unverified
paths:

```json
{
  "id": "bengaluru",
  "name": "Bengaluru",
  "region": "Karnataka, India",
  "population": "Not registered",
  "baselineTempC": null,
  "canopyCoverage": "Not registered",
  "planningCostMultiplier": 1.0,
  "defaultCrs": "EPSG:4326",
  "expectedBounds": null,
  "aliases": ["bangalore", "bengaluru-india"],
  "boundaryCandidates": [],
  "requiresUploadedBoundary": true,
  "bundled": false
}
```

The eventual `expectedBounds` must be derived from the authoritative selected
boundary, not guessed from a city-center coordinate. The catalog must not list
a path that has not been validated.

### Map-layer manifest

After validation, the manifest should look like this, with paths changed only
when real assets exist:

```json
{
  "schemaVersion": 1,
  "cityId": "bengaluru",
  "boundary": "data/cities/bengaluru/boundary/municipal_boundary.geojson",
  "layers": {
    "cheeger": "data/cities/bengaluru/overlays/cheeger_bottleneck.geojson",
    "coolingAccess": "data/cities/bengaluru/overlays/cooling_access.geojson",
    "actionReadiness": "data/cities/bengaluru/overlays/action_readiness.geojson"
  },
  "thermalMetadata": "data/cities/bengaluru/metadata/thermal_sources.json",
  "reviewOnly": true,
  "releaseStatus": "technically validated, scope-limited; promotion pending"
}
```

The manifest must validate `cityId`, schema version, repo-contained paths,
file existence, GeoJSON structure, required fields, and declared scope. It is
the only runtime layer-path source.

### Artifact catalog

Every active asset receives a stable artifact ID, kind, description, relative
path, source role, truth status, and limitation text. The artifact catalog is
an inventory, not a second map configuration mechanism.

### GeoJSON contract

Every active overlay must be a non-empty `FeatureCollection` with valid
geometry, finite coordinates, stable IDs, declared CRS convention, boundary
clipping or documented study footprint, finite numeric scores, and component
IDs when component-wise analysis is used.

Role-specific semantic requirements:

| Role | Required semantic fields |
| --- | --- |
| Cheeger | stable ID, component ID, priority, priority class, Fiedler/Cheeger provenance |
| Cooling access | stable ID, component ID where applicable, access score/class |
| Fiedler partition | stable ID, component ID, Fiedler side, seam marker when available |
| Action readiness | stable ID, street intervention signal, supporting thermal/access fields |

No synthetic cells may be added to make Bengaluru look denser or more like
another city.

## Reusable architecture

Bengaluru must use the existing shared services rather than forks:

- `core/city_onboarding_contract.py` for deterministic readiness;
- `server/cityData.ts` for catalog, manifest, artifact, and registration state;
- `core/city_maps.py` and `server/cityMaps.ts` for map payloads;
- the shared secure `/city-data/:cityId/...` route with path containment;
- shared upload validation and persisted UI registration;
- shared evidence ledger, truth status, onboarding pipeline, and map controls;
- shared render-contract bounds and lazy-loaded full overlays; and
- shared cross-runtime and deployment tests.

Bengaluru-specific implementation should be limited to catalog metadata,
provenance, manifests, artifact records, and validated data. No Bengaluru
branch should be added to the renderer, upload API, readiness algorithm, lazy
loader, or truth-status components.

## Bengaluru data validation plan

### Authoritative references consulted

The jurisdiction model in this plan was checked on 2026-12-08 against the
following Government of Karnataka sources. These references establish the
governance distinction; they do not by themselves supply a reusable GIS
boundary or grant a data license.

- [Greater Bengaluru Authority and five city corporations](https://bengaluruwest.karnataka.gov.in/about-gba)
- [Official city-corporation delimitation map portal](https://www.bbmp.gov.in/maps/)
- [Greater Bengaluru Governance Bill, 2024](https://site.bbmp.gov.in/PDF/7441.pdf)

Before Stage 2, the maintainer must locate the applicable final notification
and a lawfully reusable machine-readable boundary, then record both in the
jurisdiction decision and provenance manifests.

### Administrative boundary

Use the current authoritative Karnataka/Government of India administrative
source for the declared target scope. Record the exact authority, legal or
gazette reference, publication/version date, and whether it represents the
Greater Bengaluru Area, one of the city corporations, BBMP legacy limits,
Bengaluru Urban district, or another planning boundary.

The target scope must be selected before data download. Validate source CRS,
transformation to WGS84, non-empty geometry, finite coordinates, expected
envelope, self-intersections, duplicate geometry, and stable feature IDs.
Preserve the source checksum and retrieval date.

### Thermal evidence

Prefer source-backed Landsat Collection 2 Level-2 surface-temperature inputs or
another documented public source. Record scene IDs, dates, QA rules,
resolution, units, coverage, missing pixels, processing version, and source
URLs. A multi-scene composite must preserve the individual acquisitions and
the composite method.

### Spectral analysis

Document cell construction, graph adjacency, weighting, normalization,
connected components, parameter choices, and boundary clipping. Run at least
two reasonable parameter configurations and record stability of the dominant
partition and bottleneck.

If Bengaluru has disconnected valid thermal components, use component-wise
analysis by default. Do not bridge components with virtual edges, fill QA gaps
solely to force connectivity, or report citywide lambda-two/conductance values
without an approved aggregation policy.

### Cooling access

Define whether the layer is a least-cost proxy, inferred sink linkage, or
measured service-access surface. Record parks, cooling centers, network,
barriers, travel assumptions, capacity, hours, accessibility, and missing
inputs where applicable. Do not call a proxy measured human access.

### Action readiness

The formula, source fields, score direction, thresholds, and version must be
declared. Action readiness remains a planning-screen signal and must not be
described as an approved project, engineering recommendation, guaranteed
benefit, or health impact forecast.

## Release levels

| Level | UI status | Capability | Prohibited interpretation |
| --- | --- | --- | --- |
| Bengaluru-0 | Needs local data | Discover selected Bengaluru scope and start onboarding | No local finding |
| Bengaluru-1 | Boundary registered | Inspect administrative scope and register evidence | No complete study claim |
| Bengaluru-2 | Evidence staged | Review source-backed inputs and limitations | No derived citywide ranking |
| Bengaluru-3 | Validated for scoped review | Use aligned, coverage-constrained layers for investigation | No citywide causal or project-approval claim |
| Bengaluru-4 | Ready for full study | Enter the released study workflow | No guarantee of safety, health outcome, or procurement result |
| Bengaluru-5 | Promoted citywide analysis | Use only after approved aggregation, sensitivity, independent comparison, and domain review | No causal claim beyond validated evidence |

Positive status language should remain precise: **Validated for scoped review**
is better than a generic success badge that implies a citywide conclusion.

## Failure handling and resilience

- Ambiguous jurisdiction: block release and ask the user to choose Greater
  Bengaluru, a named city corporation, Bengaluru Urban district, or a ward.
- Missing manifest: show upload-first state; never fall back to another city.
- Invalid GeoJSON: preserve the rejected file record and show actionable
  errors without activating it.
- Partial registration: preserve accepted roles and show only the next missing
  role.
- CRS mismatch: block activation until the source CRS and transformation are
  declared and validated.
- Stale upload: compare checksum and processing version before replacement.
- Lazy-load failure: retain the bounded preview and expose retry plus full
  counts.
- Deployment omission: fail release if any manifest-referenced asset is absent
  from the build artifact.
- Cross-runtime mismatch: block promotion if Python and Node disagree on ID,
  paths, counts, truth status, or scope.
- Security failure: reject arbitrary paths, executable uploads, unsafe HTML,
  and files outside the approved city or upload root.

## Test strategy

### Contract tests

Cover Bengaluru identity and aliases, jurisdiction scope, CRS transformation,
boundary geometry, manifest path containment, artifact existence, checksums,
role-specific fields, finite scores, components, coverage, action derivation,
deterministic IDs, cache invalidation, bounded previews, lazy assets, and safe
upload-first behavior.

### Cross-runtime tests

Compare Python and Node for city ID, boundary path, manifest paths, thermal
source count, Cheeger/cooling/Fiedler/action counts, full versus bounded
counts, truth status, caution text, readiness, evidence scope, warnings, and
next steps.

### UI tests

Test that:

1. Bengaluru starts as **Needs local data**.
2. The UI requires a declared jurisdiction before accepting the boundary.
3. Boundary upload previews CRS, geometry, count, extent, and scope.
4. Registration survives refresh and server restart as designed.
5. Each evidence role reports its own state.
6. Progress reaches 100% only after server validation.
7. No other city's data is displayed.
8. Full partition and Cheeger seam remain distinct controls.
9. Lazy-load failures preserve preview and provide retry.
10. Review-only and scope-limited language remains visible.

### Deployment tests

Build from a clean checkout and verify every manifest asset is included. Run
Python contracts, web tests, Node server contracts, TypeScript checks,
security/path tests, asset checks, and `git diff --check`.

## Implementation sequence

1. **Implemented:** add Bengaluru identity, aliases, scaffolding, and generic
   no-fallback contract tests while keeping the city upload-first.
2. **In progress:** confirm target jurisdiction semantics and complete the
   scope decision record.
3. Obtain and preserve the authoritative boundary for the selected scope.
4. Add source provenance, CRS transformation, checksum, geometry QA, and the
   promoted WGS84 boundary copy.
5. Add Bengaluru catalog and artifact entries only for real validated files.
6. Add `map_layers.json` only after every declared path exists and validates.
7. **Implemented:** register source-backed thermal metadata and reproducible
   processed inputs through the checksum-bound thermal promotion contract.
8. **Implemented as non-promoted candidates:** generate component-wise spectral and cooling candidates without synthetic
   gap filling.
9. **Implemented as non-promoted candidates:** add a Fiedler partition and a
   separate Cheeger seam artifact.
10. **Implemented as a non-promoted candidate:** derive Action Readiness from
    aligned thermal and cooling inputs.
11. Run Python, Node, UI, security, and clean-checkout deployment contracts.
12. Mark Bengaluru **Validated for scoped review** when scoped gates pass.
13. **In progress:** complete independent-source and accountable domain review;
    same-product temporal replication and geometry persistence now pass.
14. Promote to **Ready for full study** or **Promoted citywide analysis** only
    after sensitivity, independent evidence, domain review, and approved
    aggregation/gap-treatment gates pass.

## Maintainer acceptance checklist

- [x] Canonical ID is `bengaluru`; Greater Bengaluru Area is selected in the
  jurisdiction decision record.
- [x] Greater Bengaluru, city corporation, BBMP legacy, district, metro, and
  ward boundaries are not confused.
- [x] Authoritative source, legal/dataset reference, URL, date, license, CRS,
  transformation, checksum, and jurisdiction are recorded.
- [x] Boundary geometry passes structural, bounds, CRS, and coordinate checks.
- [x] Catalog and runtime registration contain only real validated paths.
- [x] Canonical `map_layers.json` exists and all paths remain inside the
  Bengaluru city root.
- [x] Candidate thermal metadata records source, dates, units, resolution, QA,
  processing, coverage, and limitations.
- [x] Every active candidate GeoJSON is non-empty, valid, stable-ID, clipped, and role
  contract compliant.
- [x] Components, coverage gaps, and unavailable pixels are reported.
- [x] No synthetic cells or virtual edges were added.
- [x] Candidate Action Readiness is explicit and deterministically derived from aligned
  inputs.
- [x] Candidate and promoted artifacts are separate and truth-labelled.
- [x] Python and Node contracts agree on boundary scope, paths, and thermal
  acquisition status.
- [ ] UI upload state survives refresh and restart as designed.
- [ ] Bounded and lazy-loaded layers expose accurate counts.
- [ ] Security/path containment tests pass.
- [ ] Clean-checkout build includes every manifest asset.
- [x] Status language is encouraging but scope-limited.
- [ ] Independent-sensor evidence, domain review, and promotion approval
  are recorded before any citywide conclusion is shown.

## Definition of done

Bengaluru is **fully integrated for scoped review** when the UI can onboard or
open the declared Bengaluru jurisdiction, display the registered boundary and
every released evidence layer, show provenance and limitations, preserve
registration state, pass the shared Python and Node contracts, pass UI and
security tests, and build from a clean checkout with all manifest assets
present.

Bengaluru is **promoted for citywide analysis** only when it has a documented
aggregation or gap-treatment policy, stable sensitivity results, independent
evidence comparison, local/domain review, and an approved release record.
Successful upload or schema validation alone must never imply that stronger
claim.
