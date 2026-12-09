# City onboarding contract

This is the contract every new city must satisfy before it is presented as a
full study. It is independent of city names, map vendors, or UI routes.
Last reviewed: 2026-12-08.

## Activation is not release

Interactive city activation has a separate 30-minute service-level objective.
When canonical identity, required legal scope, and a structurally valid
boundary are supplied, the city-scoped workspace and boundary map are usable.
Thermal acquisition, graph processing, local review, and full-study promotion
continue independently and cannot remove that workspace.

Every runtime exposes `activationSla` with four milestones: workspace, scope
and boundary, thermal evidence, and full-study release. Only the first two are
inside the 30-minute activation target. The latter two remain evidence and
governance stages, never simulated loading work.

```bash
make validate-city-fast-path ONBOARD_CITY=<city-id>
```

The detailed analysis and time budget are recorded in
[`CITY_ONBOARDING_30_MINUTE_RCA.md`](CITY_ONBOARDING_30_MINUTE_RCA.md).

## One command

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The same report is available from
`GET /api/v1/cities/{city_id}/onboarding-contract`.

## Readiness states

| State | Meaning | Product behavior |
| --- | --- | --- |
| `ready` | A complete registered evidence package, spectral triad, Action Readiness contract, and thermal metadata are present and valid. | Full study features may be enabled. |
| `upload_first` | The city is supported by the catalog, but local evidence is not present yet. | Show onboarding instructions and neutral/empty evidence states. |
| `blocked` | A registered package violates the contract or contains invalid files. | Do not enable full study features; fix the reported errors. |

`upload_first` is a successful safety state, not a failed request. It prevents
the application from silently borrowing Boston data for another city.

## Catalog-wide release-state contract

Every catalog entry must resolve to exactly one city-neutral release mode:
`full_study`, `scoped_review`, `thermal_only`, `boundary_only`, or
`identity_only`. The validator derives the mode from registered artifacts and
runtime capabilities; it never infers readiness from a filename, city name, or
route. A full study requires a complete spectral triad and Action Readiness.
A thermal-only city exposes its promoted observation while keeping spectral,
priority, Action Readiness, and scenario capabilities disabled. Every
referenced path must remain inside that city's root.

```bash
make validate-all-city-release-states
```

This check is part of the repository quality gate. Adding or changing one city
cannot silently alter another city's release behavior.

## Required city profile

The shared `data/city_catalog.json` entry must provide a unique canonical id,
display name, aliases, region, valid geographic bounds where possible, a
default CRS, explicit boundary requirements, and a plain-language description.

Unknown measurements must remain unavailable (`null` or an explicit “Not
registered” label), never a numeric default. Cities whose legal geography is
ambiguous declare an optional, reusable `onboarding` block with
`jurisdictionRequired`, `scopeNotice`, and `jurisdictionOptions`. Every option
has a stable `id`, `type`, `label`, and `description`.

Python, Node, and the browser consume this configuration without branching on
a city name. When required, jurisdiction is a separate onboarding gate and
must pass before a boundary upload is accepted.

Jurisdiction selection is a non-overwriting transaction bound to one catalog
option. It preserves authority, notification/dataset version, effective date,
HTTPS source, reuse terms, source CRS, and decision notes. The application must
not infer a district, metro, legacy boundary, corporation, or ward from a city
name.

```bash
PYTHONPATH=. .venv/bin/python scripts/select_city_jurisdiction.py --help
```

Boundary onboarding accepts only a registered catalog boundary or uploaded
Polygon/MultiPolygon GeoJSON. Demo boundaries are not an onboarding source.
The client preview improves feedback, but the server repeats size, structure,
geometry, finite-coordinate, and configured-envelope checks.

## Candidate-to-boundary promotion contract

A parseable boundary is only a candidate. Cities may use KML or GeoJSON during
quarantined intake, but registration requires a separate
`metadata/boundary_promotion.json` decision. Run:

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_boundary_promotion.py \
  --city-id <city-id>
```

`review_required` is a valid intermediate state when all three named reviews
exist and remain explicitly `pending`; it is never promotion-eligible. An
`approved` record is promotion-eligible only when the immutable source and
derived artifact hashes match; the selected jurisdiction exactly matches the
catalog-configured decision; publisher, HTTPS source, version/notification,
reuse terms, source CRS, and transformation are documented; the candidate
geometry report passes; authoritative scope comparison is recorded; and the
jurisdiction, reuse-terms, and geometry reviews are all approved. Validation
does not copy, register, or promote a file.

Externally downloaded bytes should first enter the immutable source-capture
contract. Capture refuses overwrite, verifies an optional expected SHA-256,
and writes a city-scoped receipt containing source, publisher, reuse evidence,
retrieval method, media type, byte length, and checksum. Receipt-backed review
packages must match those fields exactly; changing the artifact or receipt
invalidates promotion.

```bash
PYTHONPATH=. .venv/bin/python scripts/capture_city_source.py --help
```

The review package and registration transaction are separate commands. The
first creates deterministic candidate/report records and refuses to overwrite
an existing package. The second accepts only a promotion-eligible record,
writes provenance, validation, and a checksum-bound registration marker, and
writes the canonical boundary last. The runtime ignores canonical-looking
files without that valid marker and ignores registered files after hash drift.

```bash
PYTHONPATH=. .venv/bin/python scripts/prepare_city_boundary_review.py --help
PYTHONPATH=. .venv/bin/python scripts/record_city_boundary_review.py --help
PYTHONPATH=. .venv/bin/python scripts/finalize_city_boundary_promotion.py --help
PYTHONPATH=. .venv/bin/python scripts/promote_city_boundary.py --help
```

The onboarding report exposes this as `onboardingGates.boundaryPromotion`.
This is additive and does not change the stable runtime `capabilities` object.

## Thermal acquisition planning contract

Thermal research is planned in
`metadata/thermal_acquisition_plan.json`, separate from released
`thermal_sources.json`. Run:

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_thermal_acquisition_plan.py \
  --city-id <city-id>
```

The plan registers product adapters and their asset, unit, QA, discovery, and
non-promotion rules. Active research requires a promotion-eligible boundary
and a reviewed date window. Inventory and processing states additionally
require a city-scoped, hashed, non-promoted scene inventory. Processing also
requires a checksum-bound, non-promoted boundary-QA report and an explicit
approval tied to its top-ranked scene and exact report hash. Reported scene cloud cover is a discovery hint, never
proof of usable city coverage. The onboarding report exposes the state through
`onboardingGates.thermalAcquisition`.

Once the plan reaches `research`, provider requests can be generated without
contacting providers or creating evidence. Requests are bound to the canonical
boundary checksum and reviewed date window, and adapters produce provider-
specific USGS STAC or NASA CMR parameters. The builder fails closed before
boundary promotion or date-window review.

The transition to `research` is transactional. It requires a promotion-
eligible boundary and records an approved local date-window review with named
reviewer, date, and evidence. Hand-editing start and end dates is insufficient.

```bash
PYTHONPATH=. .venv/bin/python scripts/activate_city_thermal_research.py --help
PYTHONPATH=. .venv/bin/python scripts/build_city_thermal_inventory_requests.py \
  --city-id <city-id> --output data/cities/<city-id>/thermal/inventory_requests.json
PYTHONPATH=. .venv/bin/python scripts/fetch_city_thermal_inventory.py \
  --city-id <city-id> --fetched-at YYYY-MM-DD
```

Provider execution is a separate bounded transaction. It accepts only the
registered USGS and NASA adapter endpoints, enforces response-size and timeout
limits, preserves exact response bytes, records a SHA-256 for every response,
and advances the plan to `inventory_ready` only after the complete package
validates. Provider metadata remains explicitly non-promoted. A failed or
partial fetch leaves the reviewed research plan unchanged.

Raster processing is also bound to the reviewed inputs. The processing command
accepts only the exact inventory and boundary paths and SHA-256 values recorded
by the checksum-bound scene QA report. Substituting another inventory with the
same scene ID, changing the boundary, or drifting either file fails closed.

### Independent-sensor execution contract

Independent-sensor selection is city-neutral and remains non-promoted. A
selection must match the catalog-resolved provider inventory path and checksum;
every selected granule must exist in that inventory and belong to its declared
observation time. The flattened granule list must exactly match the ordered
overpass groups. Validate it before authenticated work:

```bash
make validate-city-ecostress-acquisition CITY=<city-id> \
  SELECTION=data/cities/<city-id>/metadata/ecostress_acquisition_selection.json
```

Downloads execute one overpass at a time from that validated selection. LP
DAAC assets use an in-memory Earthdata Basic/OAuth session: credentials are
read only from the process environment, the Basic handler is scoped to the
Earthdata Login host, and cookies are never persisted. Asset writes are atomic
and safely resumable, and manifests bind every file by SHA-256. Processing accepts
the manifest as an input contract and rejects altered files, cross-city files,
and manifests containing multiple observation times. Different overpasses are
separate candidates; they must never be silently mosaicked into one
"instantaneous" observation.

```bash
make download-city-ecostress-assets CITY=<city-id> \
  SELECTION=data/cities/<city-id>/metadata/ecostress_acquisition_selection.json \
  OVERPASS_INDEX=0 OUTPUT=data/cities/<city-id>/thermal/ecostress-<date>
make process-city-ecostress-candidate CITY=<city-id> \
  RAW=data/cities/<city-id>/thermal/ecostress-<date>/raw \
  MANIFEST=data/cities/<city-id>/thermal/ecostress-<date>/download_manifest.json \
  OUTPUT=data/cities/<city-id>/thermal/ecostress-<date>/processed
```

Independent comparison is also non-promoting. Each independent observation is
reprojected only for pairwise analysis against each declared reference;
source arrays remain separate. The report checksum-binds all metadata and
arrays, records median-centered spatial correlation and relative top-quintile
hotspot overlap, reports raw offsets without applying them, and requires
accountable technical and local/domain review.

```bash
make compare-city-independent-thermal CITY=<city-id> \
  REFERENCES="<reference-metadata> ..." \
  INDEPENDENTS="<independent-metadata> ..." \
  OUTPUT=data/cities/<city-id>/metadata/independent_sensor_comparison.json
```

### Independent-sensor interpretation and review contract

Comparison readiness is not review approval. Before accountable review, the
platform captures bounded hourly interpretation context for the dates and
location represented by the comparison. NASA POWER is used only for modeled
temperature, shortwave-radiation, cloud, and precipitation context. It is not
surface-temperature validation, field truth, or a basis for correcting either
sensor.

The context transaction is city-scoped, boundary-centroid based, limited to a
fixed provider host and parameter set, capped at 8 MiB, and preserved with its
exact response checksum. The review builder discovers exactly one valid city
receipt covering every compared observation; missing, ambiguous, cross-city,
modified, or incomplete context fails closed. Receipt filenames and dates are
never hard-coded into the review implementation.

```bash
make fetch-city-thermal-weather-context CITY=<city-id> \
  START=YYYYMMDD END=YYYYMMDD FETCHED_AT=<ISO-8601> \
  OUTPUT=data/cities/<city-id>/thermal/provider_responses/nasa-power-YYYYMMDD-YYYYMMDD.json
make prepare-city-independent-sensor-review CITY=<city-id>
make validate-city-independent-sensor-review CITY=<city-id>
```

The immutable review evidence combines source QA, coverage, pairwise metrics,
longitude-derived local solar time, and the checksum-bound hourly context. It
requires three distinct decisions: `technical_sensor_and_qa`,
`local_climate_interpretation`, and `release_scope_and_limitations`. Each
decision records a named reviewer, ISO date, evidence, and final approved or
rejected outcome. Decisions cannot be overwritten through the normal command.

Even an entirely approved review dossier keeps `promotionEligible: false`.
Independent-sensor review informs a later explicit release transaction; it
cannot itself promote, fuse, bias-correct, or replace source observations.

The platform may generate a reviewer-facing JSON and Markdown packet from the
current dossier. The packet is a deterministic presentation layer: it carries
the dossier checksum, automated findings, mandatory limitations, ordered gate
guidance, and its own Markdown checksum. It never supplies reviewer identity or
decisions. Any dossier or evidence change invalidates the packet.

```bash
make build-city-independent-sensor-review-packet CITY=<city-id>
make validate-city-independent-sensor-review-packet CITY=<city-id>
```

### Scoped spectral handoff preflight

Candidate generation and release are separate transactions. The generic
handoff preflight validates the component-scoped overlay set against the
registered boundary, checks geometry persistence, preserves scale sensitivity
as a review concern, verifies the independent-sensor packet, and SHA-256 binds
every candidate artifact. It never edits `map_layers.json` and always emits
`outputsPromoted: false` and `releaseEligible: false`.

```bash
make build-city-scoped-spectral-preflight CITY=<city-id> \
  CANDIDATE_METADATA=<overlay_candidate_metadata.json> \
  SENSITIVITY_REPORT=<componentwise_graph_sensitivity.json> \
  PERSISTENCE_REPORT=<componentwise_partition_persistence.json> \
  OUTPUT=data/cities/<city-id>/metadata/scoped_spectral_preflight.json
make validate-city-scoped-spectral-preflight CITY=<city-id> \
  REPORT=data/cities/<city-id>/metadata/scoped_spectral_preflight.json
```

A valid preflight may still be `blocked_preconditions`. This is the expected
state until independent-sensor review is complete, resolution sensitivity has
an accountable interpretation, and a separate scoped spectral release review
approves exact labels, limitations, rollback boundaries, and public claims.

## Thermal candidate review contract

A processed thermal candidate is never a released map layer. Before promotion,
the shared review dossier revalidates the candidate arrays and checksums, binds
the selected scene to the ranked QA report and canonical boundary hash, applies
the generic within-boundary coverage floor, and preserves all interpretation
limits. It then requires three separate accountable decisions: source and QA,
spatial coverage, and interpretation and scope.

```bash
PYTHONPATH=. .venv/bin/python scripts/prepare_thermal_candidate_review.py --help
PYTHONPATH=. .venv/bin/python scripts/validate_thermal_candidate_review.py --help
```

The generated dossier starts at `review_required` with every decision pending
and `promotionEligible: false`. Candidate discovery in the onboarding API may
describe this state to the UI, but released thermal, spectral, and scenario
capabilities remain false. Changing any linked candidate, plan, QA report, or
boundary invalidates the review.

## Thermal promotion contract

Approval and release are separate transactions. Promotion accepts only an
approved, currently valid review dossier; atomically writes the canonical
thermal source metadata, map manifest, and promotion record; and binds the
review, candidate, arrays, mask, source metadata, and manifest by SHA-256. The
source arrays are referenced in place rather than copied. Any drift revokes
runtime eligibility in both Python and Node.

```bash
make promote-city-thermal-candidate CITY=<city-id> \
  PROMOTED_BY=<reviewer> PROMOTED_AT=YYYY-MM-DD
make validate-city-thermal-promotion CITY=<city-id>
```

A thermal-only promotion unlocks only the reviewed thermal evidence. It does
not imply a spectral triad, priority ranking, Action Readiness, scenarios, or a
full-study package. Historical candidate folders remain provenance and are no
longer presented as active review work after promotion.

## Temporal replication contract

Replication is a separate, non-promoted gate. The shared planner selects the
highest-ranked QA-valid acquisition that differs from the promoted scene,
binds the plan to the promotion and QA report hashes, and requires at least 80%
valid boundary coverage. Processing remains bound to the exact reviewed
inventory and boundary.

The comparison reprojects the replication to the primary grid and records
aligned valid pixels, spatial-anomaly correlation, and relative top-quintile
hotspot overlap. Passing requires at least 10,000 overlapping pixels, 0.50
correlation, and 0.30 hotspot Jaccard. These are reproducibility gates, not
scientific promotion criteria. Same-product temporal replication always states
`independentSensor: false`; an independent sensor and accountable domain review
remain separate requirements.

```bash
make validate-city-thermal-replication ONBOARD_CITY=<city-id>
make compare-city-thermal-replication CITY=<city-id> METADATA=<candidate-metadata>
```

## Component-wise geometry persistence contract

Scale sensitivity is evaluated on geometry, not only a scalar conductance.
Across independently generated conservative resolutions, the generic validator
compares Fiedler sides orientation-invariantly and Cheeger seams by overlap.
It requires partition agreement of at least 0.75 and seam overlap of at least
0.35. Inputs and output are hash-bound and non-promoted; passing does not
release spectral, Action Readiness, or scenario layers.

## Required evidence package

When a city is promoted beyond `upload_first`, its registered package must
declare and validate:

1. a boundary artifact;
2. a Cheeger/bottleneck artifact;
3. a cooling-access artifact;
4. an Action Readiness contract;
5. provenance and schema-valid files for every declared artifact;
6. city-specific thermal metadata when thermal study features are enabled;
7. a study guide or equivalent evidence note.

The three spatial artifacts form the spectral triad. They must be complete as a
set; a partial triad is never presented as a full spectral study.

## Generic Action Readiness contract

Action Readiness is a separate planning surface. The UI must never substitute a
Cheeger layer for it. Each city declares one of these equivalent forms in
`data/cities/{city_id}/metadata/map_layers.json`:

1. `layers.actionReadiness`: an explicit GeoJSON surface whose features carry a
   numeric `street_intervention_signal`; or
2. `layers.graphCoolingAccess` plus `layers.coolingAccess`: aligned GeoJSON
   surfaces from which the shared runtime derives Action Readiness.

The derived calculation is deterministic and city-neutral:

`signal = clamp(0.6 × normalized temperature need + 0.4 × cooling-access constraint, 0, 100)`

Temperature need is normalized within the city’s registered graph cells. The
cooling-access constraint is `100 - coolingAccessScore`. The result is a
planning prioritization signal—not a direct satellite pixel, a health forecast,
an intervention guarantee, or proof of facility accessibility. Explicit and
derived implementations must expose the same canonical field and tooltip
meaning so a city can change data sources without changing the user workflow.

Boston currently declares an explicit Action Readiness artifact. New York City
declares the aligned graph-cell and cooling-access sources, so the same contract
derives its Action Readiness surface without borrowing Boston data.

## New York City gate

New York City now passes the platform, catalog, boundary, thermal, spectral
triad, package, provenance, and review portions of the contract and is reported
as `ready`. The registered study is component-wise: it does not claim one
citywide Cheeger metric, and its cooling layer is an inferred low-temperature-
sink linkage proxy rather than verified cooling infrastructure or pedestrian
accessibility.

## Regression protection

The contract is covered by `tests/test_city_onboarding_contract.py`, the city
catalog validator, the package validator, Python tests, frontend tests, Node
HTTP contract tests, lint, build, performance, lockfile, contrast, and docs-link
quality gates. Responsive smoke coverage runs at desktop, tablet, and mobile
Chromium viewports; the live browser suite additionally requires the API
service. Boston and New York readiness are asserted independently, and both
must resolve their own artifact paths.

The browser keeps route orchestration, onboarding form state, and GeoJSON
inspection separate. `CityOnboardingForm` owns the guided flow;
`boundary-upload.ts` is a pure, independently tested parser; the server remains
authoritative. This prevents route growth and keeps future city onboarding a
configuration change rather than a new implementation.
