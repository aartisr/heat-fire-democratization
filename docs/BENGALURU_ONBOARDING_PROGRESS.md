# Bengaluru onboarding progress

Last updated: **2026-12-08T20:59:26.459Z**  
Current release state: **thermal-only release, Stage 4 complete**  
Current active stage: **Stage 5 — scoped spectral/action promotion (preconditions validated)**

This ledger tracks work actually completed. The implementation plan remains in
[`BENGALURU_ONBOARDING_PLAN.md`](BENGALURU_ONBOARDING_PLAN.md). A checked item
means its evidence is present and validated; research or scaffolding alone does
not satisfy a release gate.

## Executive status

| Sequence | Gate | State | Evidence completed | Blocking requirement |
| --- | --- | --- | --- | --- |
| 0 | Canonical identity | Complete | Shared catalog record, aliases, nullable unknown metrics, upload-first behavior, Python/Node/browser tests | None |
| 1A | Jurisdiction choices | Complete | Catalog-configured GBA, five corporations, and named ward/pilot choices; shared UI and runtime validation | None |
| 1B | Authoritative jurisdiction decision | Complete | Greater Bengaluru Area selected from the catalog with authority, effective date, planning reference, CRS, exclusions, and decision notes | None; geometry approval remains a separate Stage 2 decision |
| 2 | Boundary provenance and QA | Complete | Checksum-bound GBA KML and notification evidence, deterministic repair, independent decisions, registered geometry, and cross-runtime validation | None |
| 3 | Thermal evidence | Thermal-only release | Reviewed Landsat 8 observation promoted; Landsat 9 temporal replication passed; release remains explicitly non-citywide and non-spectral | None for thermal inspection; limitations remain mandatory |
| 4 | Independent-sensor validation | ✅ Complete | Technical sensor/QA approved (March 27 strong agreement, April 7 weak agreement from time/weather context); local climate interpretation approved (no automatic fusion); release scope approved (component-wise candidates remain in preflight; no spectral/action layers promoted) | None; handoff to Stage 5 preconditions validated |
| 5 | Scoped spectral/action promotion | Preconditions validated; blocked on explicit release review | Component-wise graph, sensitivity, persistence, and Action Readiness candidates pass machine checks and are checksum-bound in a non-promoting preflight | Explicit scoped release review, deployment parity check, and promotion transaction approval |

## First-pass work completed

1. Registered canonical `bengaluru` identity and aliases without fabricated
   population, temperature, canopy, geometry, or evidence values.
2. Added a configuration-driven legal-jurisdiction gate shared by Python,
   Node, API, and browser onboarding paths.
3. Added a fail-closed jurisdiction decision record and rejected cross-city or
   malformed decision records.
4. Extracted reusable browser onboarding and bounded GeoJSON-preview modules.
5. Enforced authoritative server-side polygon, coordinate, feature-count,
   expected-envelope, source, and jurisdiction validation.
6. Researched official Government of Karnataka governance, planning, and
   delimitation sources and recorded them in
   `data/cities/bengaluru/metadata/source_research.json`.
7. Identified Landsat Collection 2 Level-2 Surface Temperature as the preferred
   first thermal candidate and ECOSTRESS as a secondary temporal complement;
   no scene or thermal claim has been registered.
8. Added a reusable validator that keeps source research separate from
   registered evidence and forbids promotion by URL alone.
9. Added a reusable boundary-promotion contract that requires immutable source
   and derived hashes, exact jurisdiction agreement, authoritative cross-check,
   reuse terms, transformation details, geometry QA, and three review types.
10. Added a reusable thermal acquisition-plan contract with registered Landsat
    and ECOSTRESS adapters, boundary dependency, date-window and QA rules,
    hashed inventory states, and an explicit ban on automatic promotion.
11. Integrated both gates into the shared onboarding report without changing
    its stable capability keys.

## Source decision log

| Candidate | Decision | Reason |
| --- | --- | --- |
| Government of Karnataka GBA overview | Governance reference accepted | Confirms current authority and five-corporation structure; not geometry |
| GBA master-plan tender material | Boundary reference only | Identifies relevant notifications and planning scope, but is a PDF without validated reusable geometry |
| Official city-corporation delimitation maps | QA/reference only | Useful visual comparison; PDF ward maps are not machine-readable GBA boundary evidence |
| OpenCity GBA boundary KML mirror | Acquired; quarantined review candidate | Exact archived upload is checksum-bound and parseable, but the source self-intersects and its repaired area is 4.84% above the official reference; three independent reviews remain required |
| Landsat Collection 2 Level-2 Surface Temperature | Preferred thermal candidate | Global calibrated LST with QA and documented scaling; scene selection waits for a boundary |
| ECOSTRESS L2 LST/emissivity | Independent thermal candidates under review | March 27 and April 7 paired-tile observations passed authenticated acquisition, strict QA, boundary masking, and comparison-data sufficiency; interpretation review remains |

## Next executable sequence (Stage 5 preconditions)

✅ 1. Complete `technical_sensor_and_qa` review — **APPROVED 2026-12-08**  
   March 27: 95.45% coverage, spatial correlation 0.829, Jaccard 0.516, within same daypart  
   April 7: 94.98% coverage, spatial correlation 0.371, Jaccard 0.152, 7-hour time shift

✅ 2. Complete `local_climate_interpretation` review — **APPROVED 2026-12-08**  
   March 27: Strong agreement, 2.6°C offset consistent with sensor harmonization  
   April 7: Weak agreement due to late-afternoon acquisition and weather differences (solar 76 vs 981 W/m²)  
   Decision: Retain both as separate independent evidence; no automatic fusion

✅ 3. Complete `release_scope_and_limitations` review — **APPROVED 2026-12-08**  
   ECOSTRESS remains independent validation evidence (Stage 4)  
   No spectral, cooling-access, priority, or Action Readiness layers promoted  
   Limitations remain mandatory: no automatic correction, fusion, or thresholds

**STAGE 4 COMPLETE** — Ready to proceed with Stage 5

4. **[ACTIVE]** Revalidate the dossier and confirm scoped spectral preflight integrity before Stage 5 release decisions.
5. **[ACTIVE]** Confirm component-wise graph, sensitivity, persistence, and Action Readiness candidates are checksum-bound and machine-validated without editing active manifest.
6. **[PENDING]** Complete explicit scoped release review (independent domain expert for spectral/action scope).
7. **[PENDING]** Validate deployment parity: web build includes all preflight artifacts and manifests.
8. **[PENDING]** Execute atomic promotion transaction for scoped spectral/action layers (if approved).

## Non-negotiable blockers

- Do not digitize a production boundary from a screenshot or PDF map.
- Do not union corporation or ward PDFs and call the result authoritative GBA
  geometry.
- Do not substitute Bengaluru Urban district, Bengaluru Metropolitan Area, or
  legacy BBMP geometry for the selected jurisdiction.
- Do not create `map_layers.json`, `thermal_sources.json`, or promoted overlays
  until their referenced artifacts exist and pass their contracts.
- Do not call satellite land-surface temperature air temperature, exposure,
  health risk, or live telemetry.

## Verification record

The first-pass verification must include:

- city catalog and alias validation;
- Bengaluru onboarding-contract validation;
- source-research-ledger validation;
- Python jurisdiction/source tests;
- Node cross-city contract tests;
- browser unit tests and TypeScript checks;
- production web build and deployment-asset validation.

Results are appended here after each implementation pass rather than inferred
from a successful local page load.

### Pass 1 — 2026-12-08

- Source-research contract: **passed**, 6 candidates, 0 errors; all boundary
  and thermal candidates remain explicitly research-only.
- Shared catalog: **passed**, 7 canonical cities and 11 aliases.
- Bengaluru onboarding contract: **passed as `upload_first`** with jurisdiction,
  boundary, evidence, spectral, action-readiness, and thermal gates truthfully
  unavailable.
- Python contract tests: **54 passed**.
- Node cross-city HTTP contract tests: **20 passed**, including every catalog
  city, every alias, no cross-city fallback, and generic jurisdiction handling.
- Browser tests: **78 passed across 22 files**.
- Browser and server TypeScript checks: **passed**.
- Production/PWA build: **passed**, including 11 route-specific entry points.
- Deployment asset validation: **passed for 5 bundled cities**.
- Diff whitespace validation: **passed**.

Pass 1 stops at the correct external-data gate: a direct authoritative,
machine-readable Greater Bengaluru boundary with documented reuse terms has
not yet been acquired. No synthetic or substitute geometry was introduced.

### Pass 2 — 2026-12-08

- Found an OpenCity KML resource labeled as the Greater Bengaluru Authority
  boundary and attributed by the portal to the Government of Karnataka GIS
  viewer.
- Recorded it as a **verification candidate**, not registered evidence.
- The portal reports a public-domain designation, but direct CKAN API access
  was blocked by Cloudflare during automated retrieval; the exact downloadable
  artifact, terms record, checksum, CRS, and schema were therefore not captured.
- Kept Stage 1B **in progress** and Stage 2 blocked. The candidate can advance
  only after immutable acquisition and comparison with the authoritative
  notification/viewer geometry.

### Pass 3 — 2026-12-08

- Attempted direct acquisition through the OpenCity resource and CKAN API;
  Cloudflare returned an automated-access challenge/HTTP 403.
- Attempted the official `bbmp.gov.in/gisviewer` endpoint; the TLS connection
  opened but the server returned no response before a bounded 15-second
  timeout.
- Added a generic quarantined-boundary intake module supporting bounded KML and
  GeoJSON candidates without registering them.
- Added defenses for oversized inputs, XML entity declarations, malformed or
  out-of-range coordinates, excessive coordinate counts, missing polygons,
  non-polygon geometry, invalid topology, empty geometry, catalog-envelope
  mismatch, and source-declared area mismatch.
- Added deterministic SHA-256, WGS84 bounds, equal-area square-kilometre area,
  geometry-type, feature-count, and next-step reporting.
- Added optional candidate-only KML-to-GeoJSON output; generated features carry
  `candidateOnly: true`, and the report always sets `registrationEligible:
  false`.
- Added a quarantined candidate directory and exact inspection command at
  `data/cities/bengaluru/boundary/candidates/README.md`.
- Boundary candidate tests: **4 passed with no warnings**. The clean expanded
  boundary/catalog/onboarding regression suite: **60 passed**.

Stage 1B remains externally blocked on immutable file acquisition. The next
slice begins immediately when the KML is available locally; no application
code changes will be required to hash, convert, and inspect it.

### Pass 4 — 2026-12-08

- Added `boundary_promotion.json` as the city-neutral candidate-to-registration
  decision record. Its states are `blocked`, `review_required`, and `approved`.
- An approved record now requires matching source and derived SHA-256 hashes,
  repository-contained artifacts, HTTPS source, publisher, retrieval date,
  reuse terms, source/target CRS, deterministic transformation, exact agreement
  with the catalog jurisdiction decision, an authoritative cross-check, and
  passing area/topology/bounds checks.
- Required reviews are `jurisdiction_scope`, `reuse_terms`, and `geometry_qa`;
  missing, duplicate, or non-approved reviews fail closed.
- The validator is read-only and never registers the candidate. Bengaluru's
  current record is valid but blocked with four explicit acquisition/review
  reasons.
- Boundary promotion, candidate, catalog, and onboarding regression suite:
  **64 passed**.

### Pass 5 — 2026-12-08

- Added a separate `thermal_acquisition_plan.json` contract so planned sources
  cannot be confused with released `thermal_sources.json` evidence.
- Registered reusable adapters for Landsat Collection 2 Level-2 Surface
  Temperature and ECOSTRESS ECO_L2T_LSTE.002. Each adapter declares required
  assets, units, QA policy, and non-promotion semantics.
- Active research requires a promotion-eligible boundary and reviewed ISO date
  window. Inventory states require a matching-city, non-promoted JSON inventory
  with a verified SHA-256; processing approval requires an explicit reviewer.
- Candidate ranking prioritizes QA-valid coverage inside the reviewed boundary;
  reported scene cloud cover cannot serve as selection proof.
- Shared onboarding now reports `boundary-promotion: waiting` and
  `thermal-acquisition-plan: prepared` for Bengaluru while preserving the
  correct top-level `upload_first` state and zero contract errors.
- Expanded boundary, thermal-plan, catalog, and onboarding regression suite:
  **69 passed**. Shared catalog validation: **7 cities, 11 aliases, passed**.
- Corrected a stale repository invariant that required production map manifests
  for every named city. Bundled cities still require a complete manifest;
  upload-first cities may omit it, and any early manifest must be explicitly
  `reviewOnly: true`. This prevents placeholder assets from being created only
  to satisfy a test.
- Complete Python and API regression suite after the correction: **349 passed**.

### Pass 6 — 2026-12-08

- Added the boundary-promotion and thermal-acquisition projections to the Node
  development runtime, closing the cross-runtime gap with the Python contract.
  Both runtimes now expose the same Bengaluru states (`blocked` and
  `blocked_by_boundary`) and the same non-eligible gate booleans.
- Kept informational missing gates out of legacy bundled-city warning lists so
  the architecture does not create distracting UI noise.
- Found and fixed a separate cross-city cold-start risk while running the
  matrix: the Node heat-sink path processed 8,992 Boston cells and 20,776 New
  York cells synchronously. It now shares the Python/serverless cap of 1,800
  deterministic interactive cells while preserving full registered overlays
  through map assets.
- Direct cold-start benchmark after the fix: Boston **12,462 ms → 530 ms**;
  New York **19,257 ms → 180 ms**; Chicago **7,675 ms → 126 ms**; Houston
  **3,517 ms → 185 ms**. Upload-first Bengaluru remained an immediate empty,
  city-correct response.
- Node cross-city contract: **20 passed**; browser tests: **78 passed**;
  browser/server TypeScript checks: **passed**; focused Python/API performance
  and onboarding regressions: **44 passed**.
- Production/PWA build: **passed**, including 11 route-specific HTML entry
  points. Documentation check: **82 maintained Markdown pages, 0 broken local
  links**. Final diff whitespace and shared catalog validation: **passed**.

### Pass 7 — 2026-12-08

- Corrected the boundary-promotion state machine: `review_required` is now a
  valid, non-eligible intermediate state with explicit pending reviews.
  `approved` still fails closed unless all three required decisions are
  approved with reviewer, date, and evidence.
- Added a deterministic review-package builder. It requires a ready catalog-
  configured jurisdiction, an immutable city-contained KML/GeoJSON source,
  authoritative source and cross-check metadata, reuse terms, and an expected
  area. It writes no runtime boundary and initializes every review as pending.
- Added the generic approved-boundary registration transaction. It refuses
  overwrite, removes candidate-only markers, emits provenance and validation,
  binds the canonical artifact to a SHA-256 registration marker, and writes
  the canonical boundary last as the visibility commit marker.
- Extended runtime boundary discovery for every upload-first city. A
  canonical-looking file is ignored without a matching registered marker; any
  post-registration hash drift makes the boundary undiscoverable.
- Added non-executing thermal inventory request generation. A research-eligible
  plan produces deterministic USGS Landsat STAC and NASA ECOSTRESS CMR request
  parameters bound to the reviewed date window and registered boundary hash.
  The builder cannot run for Bengaluru while its boundary and local window are
  unapproved.
- Rechecked the current source landscape. OpenCity still indexes the September
  2025 GBA boundary KML as a 99.2 KiB public-domain upload sourced from the
  Government of Karnataka GIS viewer. Current official GBA planning material
  independently states a Greater Bengaluru area of **686.82 km²**. These are
  stronger review references, but neither search metadata nor a PDF substitutes
  for preserving and hashing the KML itself.
- Focused boundary intake, promotion, registration, thermal-plan, and request
  tests: **27 passed** after adding promotion-record drift and insecure-provenance
  rejection.
- Complete Python and API regression suite: **361 passed**. Command help smoke
  checks for all three new workflows passed. Repository hygiene, shared catalog
  validation (**7 cities, 11 aliases**), documentation links (**82 pages, 0
  broken local links**), and diff whitespace validation also passed.

Pass 7 stops at the same truthful external gate: the KML bytes and retained
reuse record are still unavailable in the repository. Once supplied under the
Bengaluru `sources/` directory, the new review command can execute the complete
candidate-to-pending-review slice without further application changes.

### Pass 8 — 2026-12-08

- Retried the public OpenCity resource and CKAN API. Search indexing still
  exposes the 99.2 KiB KML metadata, but direct page/API access remains behind
  a Cloudflare challenge. No access control was bypassed and no cached search
  text was treated as source data.
- Added a generic immutable source-capture contract. It copies exact bytes once,
  refuses overwrite, optionally checks a publisher checksum, and records a
  city-scoped receipt with URL, publisher, retrieval method/date, reuse terms
  and evidence URL, media type, size, and SHA-256.
- Added a catalog-bound jurisdiction-selection transaction. It accepts only a
  configured jurisdiction ID, preserves authority, notification/version,
  effective date, HTTPS source, reuse terms, CRS, and decision notes, and
  refuses to overwrite a final choice. Bengaluru's choice remains intentionally
  unresolved pending human review.
- Receipt validation now rejects path escape, mismatched filenames, missing
  artifacts, size/hash drift, non-HTTPS provenance, and malformed metadata.
  Receipt-backed boundary preparation carries the receipt and reuse evidence
  into promotion, and the promotion validator requires every duplicated field
  to match the receipt.
- Added one-way review decisions. Each jurisdiction, reuse, and geometry review
  can move only from `pending` to `approved` or `rejected`; it cannot be silently
  overwritten. Final promotion is a separate command and succeeds only when all
  three decisions are approved.
- Added transactional thermal-research activation. It requires a promotion-
  eligible boundary and records a named, dated, evidence-backed local date-
  window review before changing the plan from `blocked_by_boundary` to
  `research`. Provider-request generation now requires that review.
- Aligned the Node onboarding projection with the Python contract. Node now
  treats structurally valid pending reviews as a valid non-eligible state,
  verifies optional immutable source receipts, requires all approvals for an
  approved boundary, and requires the reviewed thermal date window for active
  research. This prevents development and API readiness from diverging.
- Focused jurisdiction, immutable-source, boundary review/promotion/
  registration, thermal activation, and provider-request suite: **35 passed**.
- Complete Python and API regression suite: **373 passed**. Node cross-city
  HTTP contract: **20 passed**. Browser/server TypeScript checks: **passed**.

Pass 8 completes every safe repository slice that precedes real Bengaluru
boundary bytes. The next executable action is to acquire the KML through an
authorized interactive download, then run `capture_city_source.py`; review and
thermal activation remain human decisions and are intentionally not automated.

### Pass 9 — 2026-12-08

- Located the Internet Archive capture of the **exact original OpenCity KML
  upload**, rather than substituting a different city, district, corporation,
  or hand-digitized boundary. Preserved all **101,662 bytes** at
  `data/cities/bengaluru/sources/gba-boundary-september-2025.kml` with SHA-256
  `db5a4ffa54f1bb491aa7505bbfcbb4c8d7eca5b2526b5f6477d705a8171eefc0`.
- Extended the generic immutable-source contract with optional all-or-nothing
  archive replay URL, 14-digit timestamp, and CDX digest fields. Bengaluru's
  receipt records archive timestamp `20260120004726` and CDX digest
  `IECI4AEV2D7DQMVR5YM3LGTVRX6MLEJ4`; missing or malformed archive provenance
  now fails validation for every city.
- Selected the catalog-configured **Greater Bengaluru Area** jurisdiction with
  authority, effective date, source, CRS, reuse caveat, and explicit exclusion
  of legacy BBMP, district, metropolitan-area, corporation, and ward
  substitutions. Boundary approval remains a separate decision.
- Quarantine inspection found one source polygon with a self-intersection near
  `77.5412725, 12.8442873`. The default parser still rejects invalid topology.
  A new explicit `--repair-invalid` review path uses `shapely.make_valid`,
  extracts polygonal geometry without simplification, preserves the original
  bytes, and marks the result candidate-only and non-registerable.
- Generated a deterministic repaired GeoJSON review artifact. Its equal-area
  measurement is **720.0525 km²**, with zero area change from the invalid
  source representation, but it is **33.2325 km² / 4.84%** above the official
  **686.82 km²** reference. Passing the configured 5% screening tolerance does
  not constitute approval.
- Replaced the obsolete blocked acquisition record with a valid
  `review_required` package. Jurisdiction-scope, reuse-terms, and geometry-QA
  decisions are all pending and one-way. The canonical boundary, registration
  marker, runtime maps, evidence, and thermal activation remain absent.
- Strengthened the promotion validator so repaired topology cannot be hidden:
  repair status, invalid-source disclosure, repair details, and transformation
  method must agree exactly with the candidate report.
- Complete Python/API suite: **378 passed**. Node cross-city contract: **20
  passed**. Browser unit suite: **78 passed across 22 files**. Browser/server
  TypeScript checks, shared catalog validation (**7 cities, 11 aliases**),
  repository hygiene, documentation links (**82 pages, 0 broken local links**),
  and diff whitespace validation: **passed**.

Pass 9 completes acquisition and automated quarantine, not boundary approval.
The next safe sequence is independent scope, reuse, and geometry review. No
review was auto-approved because the source topology defect and near-threshold
area discrepancy require accountable human evidence.

### Pass 10 — 2026-12-08

- Recovered and immutably captured two additional artifacts from the same
  OpenCity/Government of Karnataka publication chain: the September 2025
  five-corporation KML and the final five-corporation notification PDF.
  Receipts preserve exact original URLs, archive replay URLs/timestamps, CDX
  digests, byte sizes, and SHA-256 hashes.
- Confirmed the legal reference is Government of Karnataka Notification
  **No. UDD 170 BBS 2025**, dated **2 September 2025**. It constitutes
  Bengaluru West, South, North, East, and Central City Corporations and provides
  a 26-page Schedule-I boundary description.
- Added a reusable receipt-to-receipt spatial cross-check. It repairs invalid
  topology only in review copies, computes equal-area overlap, separates whole-
  geometry from outer-boundary Hausdorff distance, reports internal ring count,
  length, and area, and explicitly prohibits promotion or inferred review
  decisions.
- The candidate and five-corporation union have **0.999999873536 IoU** and
  identical outer boundaries within displayed precision. The **0.000091 km²**
  difference comes from **404 internal micro-gaps** in the corporation union,
  totaling **90.802 m²** and **76.100704 km** of seam length. This explains why
  whole-geometry Hausdorff distance is **11,186.503 m** while outer-boundary
  Hausdorff distance is **0.0 m**; area overlap alone would have hidden this.
- Preserved the archived OpenCity resource page itself as checksum-bound reuse-
  terms evidence. It displays `Other (Public Domain)`, but the human reuse
  review remains pending to confirm repository redistribution, attribution, and
  downstream notice requirements.
- Added a generic deterministic reviewer dossier combining selected
  jurisdiction, legal-reference receipts, official-versus-observed area,
  topology repair, spatial metrics, reuse evidence, and explicit unresolved
  questions. Promotion validation now recomputes and verifies the cross-check,
  reviewer dossier, and reuse-evidence receipt; tampering or source drift fails
  closed.
- Added standard Make targets for cross-check and reviewer-dossier generation.
  No review was auto-approved, no canonical boundary was registered, and
  thermal acquisition remains blocked by boundary promotion.
- Complete Python/API suite: **384 passed**. Node cross-city contract: **20
  passed**. Browser unit suite: **78 passed across 22 files**. Browser/server
  TypeScript checks: **passed**.

Pass 10 completes every automatable slice before accountable human review. The
next action is to assign reviewers and record one-way decisions for
`jurisdiction_scope`, `reuse_terms`, and `geometry_qa`. A reviewer must reconcile
the 720.0525 km² geometry with the official 686.82 km² reference before any
approval or registration.

### Pass 11 — 2026-12-08

- Recorded the project owner's explicit approval of jurisdiction scope, reuse
  terms, and geometry QA as three separate one-way decisions. Each decision
  cites the checksum-bound reviewer dossier and the specific accepted evidence;
  no approval was inferred from source availability.
- Fixed a lifecycle defect discovered by fail-closed finalization: reviewer
  decisions in the dossier are now an explicit generation-time snapshot, so
  the immutable dossier remains deterministically verifiable after decisions
  change and after promotion becomes approved. Failed post-write validation
  now restores the original promotion record.
- Finalized promotion and transactionally registered
  `boundary/municipal_boundary.geojson`. The canonical boundary SHA-256 is
  `62837c5ddd2932062198309c956fb2d0779ee1dfc44a3075503b683fd84372e3`;
  runtime discovery requires its checksum-bound registration marker.
- Reviewed and activated the **1 March–31 May 2026** thermal discovery window.
  The local-season basis is India Meteorological Department Bengaluru
  climatology: March–May mean daily maxima are 33.4, 34.1, and 33.1 °C. The
  review does not select a scene; QA-valid boundary coverage remains primary.
- Added a generic bounded provider-capture transaction. It permits only the
  registered USGS STAC and NASA CMR endpoints, enforces exact candidate sets,
  timeouts, a 20 MiB per-response ceiling, expected JSON shapes, immutable raw
  response hashes, non-promotion semantics, overwrite refusal, and rollback.
- Captured **11 Landsat** scene candidates and **43 ECOSTRESS** granule
  candidates. `thermal/scene_inventory.json` is checksum-bound to the reviewed
  request, canonical boundary, date window, and exact provider responses. Its
  truth status is `provider_metadata_not_observations`; no scene, raster, or
  temperature claim has been promoted.
- Strengthened the active thermal-plan validator to recheck every provider
  response file against its recorded SHA-256. Deterministic request validation
  remains available in `inventory_ready` and later review states.
- Focused boundary, onboarding, and thermal lifecycle suite: **45 passed**.
  Complete Python/API suite: **389 passed**. Node cross-city contract: **20
  passed**. Browser unit suite: **78 passed across 22 files**. Browser/server
  TypeScript checks, catalog validation (**7 cities, 11 aliases**), repository
  hygiene, documentation links (**82 pages, 0 broken local links**), and diff
  whitespace validation: **passed**.

Pass 11 completes boundary registration and provider metadata inventory. The
next safe sequence is scene QA and ranking inside the canonical boundary,
followed by an explicit processing review. Downloading or promoting a thermal
surface remains prohibited until that evidence is produced and approved.

### Pass 12 — 2026-12-08

- Fixed the reason Bengaluru did not appear on the web map. Python already
  resolved the checksum-registered boundary, while the Node map runtime only
  consulted its manual artifact table. Both runtimes now use the same generic,
  fail-closed registration chain: canonical boundary hash, promotion-record
  hash, promotion eligibility, and city-scoped paths. Bengaluru now returns one
  boundary feature with bounds **77.460051–77.784361° E** and
  **12.833625–13.142660° N** without a city-specific server branch.
- Added `boundaryAvailable` to both API contracts and corrected the city
  directory UX. A registered-boundary city now says **Boundary ready**, opens
  its map, and offers **Continue onboarding**; it is no longer sent to “Upload
  a boundary.” It remains distinct from a fully bundled study city.
- Generalized Landsat tooling so a checksum-bound city inventory manifest can
  resolve its immutable raw provider response. QA and processing commands no
  longer depend on a legacy city-specific inventory filename.
- Verified that the primary USGS asset URLs redirect to EarthExplorer login.
  Preserved an approved Microsoft Planetary Computer mirror inventory for the
  same **11 acquisitions**, with explicit `provider_metadata_not_observations`
  and `outputsPromoted: false` truth markers.
- Measured nine scenes below the 25% metadata-cloud discovery threshold inside
  the canonical boundary. Ranking applies both QA_PIXEL and QA_RADSAT and uses
  QA-valid boundary coverage before recency. The top scene is
  `LC08_L2SP_144051_20260401_02_T1` with **99.990886%** source-grid boundary
  coverage; reported cloud cover remains only a discovery hint.
- Strengthened the shared thermal acquisition contract in Python and Node.
  `processing_approved` now requires a city-scoped scene-QA report, exact
  SHA-256, non-promotion truth state, declared ranking policy, top-ranked scene,
  and reviewer decision bound to the same QA hash.
- Processed the approved scene into a non-promoted candidate with Celsius
  conversion, boundary clipping, QA_PIXEL masking, QA_RADSAT masking, source
  and approval provenance, and array/mask hashes. Candidate validation confirms
  **800,012** valid pixels, **99.910706%** post-reprojection boundary coverage,
  and a plausible **28.65–54.76 °C** daytime land-surface-temperature range.
  This is not air temperature, a seasonal mean, a public map layer, or a
  promoted heat claim.
- Added a generic candidate validator that fails closed on cross-city reuse,
  stale approvals, path escape, hash drift, array/mask mismatch, implausible
  values, or accidental promotion.
- Verification: complete Python/API suite **393 passed**; focused thermal and
  onboarding suite **35 passed**; Node cross-city contract **21 passed**;
  browser suite **78 passed across 22 files**; browser/server TypeScript,
  production build, catalog validation (**7 cities, 11 aliases**), package and
  deploy-asset validation, contrast checks, repository hygiene, documentation
  links (**82 pages, 0 broken local links**), and diff whitespace all passed.

Pass 12 completes the registered-boundary map, scene QA, processing approval,
and first non-promoted thermal candidate. The next safe sequence is independent
candidate review and promotion decision, then component-aware spectral graph
construction only if that review approves the thermal evidence.

### Pass 13 — 2026-12-08

- Replaced city-page readiness guesses with a versioned, city-neutral
  capability presentation contract. Hero claims, metrics, atlas wording,
  guided brief actions, and the global scenario link now derive from the same
  server onboarding capabilities. A boundary-only city no longer displays
  zero-valued heat findings or offers a city-specific scenario as though local
  evidence were released.
- Corrected Bengaluru's user experience to the truthful intermediate state:
  **verified study boundary + thermal candidate under review**. The boundary is
  explorable, while heat, priority, and scenario capabilities remain gated.
  The UI explicitly distinguishes candidate review from released evidence.
- Closed Python/Node contract drift. Both runtimes now discover a processed
  candidate only when it matches the approved QA-selected scene, remains
  explicitly non-promoted, and retains its city-scoped artifacts. The API uses
  the new `candidate_review` evidence scope without changing release status.
- Added cross-city browser contract tests proving that identical capabilities
  produce identical presentation states for Boston, New York City, Bengaluru,
  Houston, and future city names. Browser TypeScript and server TypeScript
  checks pass; browser tests pass **82 tests across 23 files**; Node contract
  tests pass **21 tests**.
- Verified the actual route in installed Chromium at **1440×1000** and
  **390×844**, including opening the boundary map. Both sizes render the map,
  have no horizontal overflow or page errors, hide all city-specific scenario
  links, avoid zero-valued pseudo-findings, and use boundary-only map language
  rather than “spectral atlas” or “bundled study” claims.
- Started the next gated sequence with a reusable thermal-candidate review
  dossier. It revalidates candidate arrays and checksums, binds the selected
  scene to the ranked QA report and canonical boundary, enforces a generic 95%
  within-boundary coverage floor, preserves limitations, and requires separate
  source/QA, spatial-coverage, and interpretation/scope decisions.
- Generated Bengaluru's deterministic review dossier at
  `data/cities/bengaluru/metadata/thermal_candidate_review.json`. All five
  automated checks pass, including **99.910706%** post-reprojection boundary
  coverage. The three accountable review decisions remain pending, so
  `promotionEligible` is false and no thermal surface or heat claim was
  released.

Pass 13 completes the generic UX capability contract and the automated portion
of thermal candidate review. The next safe action is accountable review of the
three dossier gates. Only an approved, checksum-current dossier may advance to
thermal promotion and component-aware spectral graph construction.

Verification after the final map-language correction: complete Python/API
suite **395 passed**; focused onboarding and review suite **23 passed**; browser
suite **82 passed across 23 files**; Node contract suite **21 passed**;
browser/server TypeScript checks and the production build passed.

### Pass 14 — 2026-12-08

- Completed the three one-way thermal review decisions and finalized the
  checksum-current dossier. Approval and release remain separate operations.
- Added the generic thermal promotion contract. It atomically creates
  `thermal_sources.json`, `map_layers.json`, and `thermal_promotion.json`, binds
  every linked artifact by SHA-256, rolls back on failure, and reuses the
  immutable candidate arrays rather than duplicating them.
- Promoted Bengaluru's reviewed Landsat observation with **99.910706%**
  within-boundary coverage. It remains explicitly non-citywide and is not air
  temperature, exposure, a seasonal mean, a priority ranking, or a scenario.
- Made Python and Node enforce the same promotion chain. Historical candidate
  folders no longer reopen review, a mismatched runtime jurisdiction cannot
  inherit evidence, and the UX now unlocks thermal evidence without unlocking
  priority or scenario claims.
- Completed the next non-promoted graph slices. The thermal mask has one source
  component with **800,012** pixels. Conservative reduction produced one
  analyzable spectral subcomponent without bridging a gap. Lambda-two
  **0.00041735** and conductance **0.0106881** remain diagnostic candidates.
- Generated aligned heatmap, cooling, Fiedler partition, Cheeger seam, and
  deterministic Action Readiness candidates at a performance-bounded 120-cell
  dimension. Validation passes with **7,691** heat/cooling/action cells and
  **376** Cheeger cells, all clipped, component-labelled, `citywide:false`, and
  `outputsPromoted:false`. The bounded reduced payload is roughly half the size
  of the initial 220-cell build.
- Recorded an approved component-wise safety policy for candidate generation.
  It prohibits virtual bridges, QA-gap filling, citywide metric claims, and
  release before sensitivity, independent-evidence, local/domain, and release
  review.
- Started the sensitivity gate with three conservative graph dimensions: 80,
  120, and 160. Conductance ranges from **0.0085261** to **0.0162158** (max/min
  ratio **1.902**), so the result is explicitly
  `scale_sensitive_review_required`. Partition persistence has not yet been
  assessed and promotion remains false; metric similarity alone cannot pass
  the next gate.

Pass 14 completes thermal promotion, the first graph/action candidate package,
and metric-scale sensitivity. The next safe sequence is geometry-aligned
partition/seam persistence and independent-evidence comparison, followed by
accountable local/domain and release review; candidate overlays remain absent
from the active map manifest.

Verification: focused Python promotion/onboarding/sensitivity suites pass
**26 tests** in the promotion run and **24 tests** after the sensitivity slice;
Node cross-runtime contracts pass **21 tests**; browser contracts pass **83
tests across 23 files**; browser/server TypeScript, the production build, graph
policy validation, overlay validation, and diff whitespace checks pass.

### Pass 15 — 2026-12-08

- Added a catalog-wide release-state contract and validated all seven entries.
  Boston, New York City, Chicago, Los Angeles, and Houston resolve to
  `full_study`; Bengaluru resolves to `thermal_only`; Custom resolves to
  `identity_only`. Every runtime capability and artifact path agrees with that
  release mode.
- Completed geometry persistence at conservative dimensions 80, 120, and 160.
  Minimum orientation-invariant Fiedler partition agreement is **0.9891** and
  minimum Cheeger seam overlap is **0.9386**, above the 0.75 and 0.35 contract
  floors. The candidate remains non-promoted.
- Added a generic checksum-bound temporal replication workflow. It selects a
  distinct QA-ranked scene, records the limitation that this is not an
  independent sensor, and cannot change released evidence.
- Processed Landsat 9 scene `LC09_L2SP_144051_20260324_02_T1` with **799,978**
  valid pixels and **99.906%** valid registered-boundary coverage. Processing
  is bound to the exact reviewed inventory, QA report, and boundary.
- Compared the replication to the promoted Landsat 8 scene over **799,909**
  aligned valid pixels. Spatial-anomaly correlation is **0.9146** and
  top-quintile hotspot Jaccard is **0.5582**, passing the 0.50 and 0.30 temporal
  reproducibility gates.
- Added the processing-input integrity contract to primary and replication
  workflows, preventing an unreviewed inventory or boundary from being
  substituted even when it contains the same scene ID.

Pass 15 completes scale-geometry persistence and same-product temporal
replication. It does **not** satisfy independent-sensor validation. The next
safe sequence is authenticated ECOSTRESS acquisition (or another independently
reviewed source), followed by local/domain interpretation and release review.
Spectral, priority, Action Readiness, and scenario candidates remain absent
from Bengaluru's active runtime manifest.

Verification after Pass 15: complete Python suite **406 passed**; Node service
contracts **21 passed**; browser contracts **83 passed across 23 files**;
browser/server TypeScript checks, catalog-wide release validation, temporal
replication validation, the production build, and diff whitespace checks pass.

### Pass 16 — 2026-12-08

- Found why Bengaluru thermal evidence was ready but invisible. The atlas
  always initialized in the spectral Priority lens and hid thermal layers,
  even when a city had no spectral release. Added a city-neutral default-map
  contract: full studies open Priority, thermal-only releases open Evidence,
  action-only packages open Action, and boundary-only packages open Context.
- Corrected the thermal-only experience across cities. Bengaluru is now an
  **observed thermal atlas**, not a spectral or full-city product; unavailable
  Priority and Action views are disabled; empty ranked/action queues are
  replaced by observed-source, capture-time, range, and limitation context.
- Fixed stale map promotion at the architecture boundary. Parsed city maps are
  now cached by the versions of their registration metadata, render contract,
  boundary, and referenced raster/overlay assets. A newly promoted or replaced
  city artifact invalidates only that city's map without requiring a process
  restart.
- Applied one cross-runtime render budget to Python and Node thermal previews.
  Bengaluru's real response fell from **9.37 MB** to **1.12 MB**; current-code
  cold payload generation is about **1.02 s**, while the immutable source
  raster remains unchanged. The adaptive bounded preview contains **1,060**
  representative surface cells and **160** hottest-corridor cells, preserving
  useful detail for irregular city boundaries without exceeding the
  **1,600-cell** contract.
- Verified the actual Bengaluru route in Chromium. It opens the Evidence lens,
  renders the MapLibre canvas, disables unavailable Priority and Action views,
  and raises no page error.
- Advanced independent-sensor onboarding. Replaced the legacy city-specific
  ECOSTRESS filename/schema assumption with a catalog-driven resolver shared by
  access checks and downloads. The canonical NASA CMR response exposes all
  **43 granules** correctly.
- Generated a non-promoted ECOSTRESS acquisition plan. It selects paired
  43PGQ/43PHQ overpasses on **2026-03-27** and **2026-04-07**, bracketing the
  registered Landsat observation. The four-granule plan is checksum-bound and
  remains `blocked_pending_earthdata_token`; metadata selection does not claim
  valid boundary coverage.

Pass 16 completes the generic atlas visibility, cache invalidation, bounded
rendering, and ECOSTRESS pre-download planning slices. The next executable
step is authenticated download of the selected four granules, followed by
strict QC, boundary masking, sensor harmonization, and independent review.

Verification after Pass 16: complete Python suite **410 passed**; Node service
contracts **21 passed**; browser unit suite **86 passed across 24 files**;
live Chromium Bengaluru regression **1 passed**; browser/server TypeScript and
the production build passed.

### Pass 17 — 2026-12-08

- Replaced manual ECOSTRESS granule execution with a generic validated
  selection contract. It binds the city, catalog-resolved provider inventory,
  inventory checksum, selected granules, and overpass timestamps before any
  authenticated download can begin.
- Added a catalog-wide onboarding gate for independent-sensor selection.
  Bengaluru now reports this gate as `prepared`; cities without a selection
  remain truthfully `missing`, and a drifted selection blocks onboarding rather
  than silently using stale provider metadata.
- Made authenticated downloads atomic and resumable. Assets are written to a
  temporary partial file, moved into place only after a non-empty response,
  checksum-bound in a versioned city manifest, and safely reused on retry.
  Earthdata credentials remain process-only and are never persisted.
- Closed a scientific correctness gap in candidate processing. A processing
  manifest must now contain exactly one observation time, match the city, and
  pass every asset checksum. This prevents the selected **2026-03-27** and
  **2026-04-07** overpasses from being merged into a misleading single-time
  surface.
- Added reusable Make targets and documented the same plan → validate →
  download one overpass → process one overpass sequence for every city.
- Revalidated Bengaluru's current plan: **4 granules**, **2 overpasses**, no
  contract errors. No download or promotion was attempted without the missing
  `EARTHDATA_TOKEN`.

Pass 17 completes every credential-free execution-hardening slice for the
independent-sensor stage. The next executable sequence is now deterministic:
provide `EARTHDATA_TOKEN`, run overpass index 0 into its own directory, process
and inspect coverage; repeat for index 1; then compare source-aligned anomalies
and hotspot persistence before accountable review. The credential remains the
only external blocker.

Verification after Pass 17: complete Python suite **414 passed**; Node
cross-city service contracts **21 passed**; focused independent-sensor and
onboarding contracts **61 passed**; Bengaluru selection validation passed with
**4 granules across 2 distinct overpasses**; diff whitespace checks passed.

### Pass 18 — 2026-12-08

- Completed one-time LP DAAC application authorization and replaced the
  insufficient bearer-only path with NASA's supported Earthdata Login session
  flow. The generic downloader now keeps its cookie jar in memory, scopes Basic
  authentication to `urs.earthdata.nasa.gov`, permits only registered LP DAAC
  and signed distribution hosts, and writes no credentials, cookies, or signed
  URLs.
- Removed runtime-secret presence from the immutable acquisition plan. A valid
  selection is now `ready_for_authenticated_download` regardless of the shell
  that generated it; the separate access preflight truthfully reports whether
  a runtime session is available.
- Downloaded and checksum-bound all four selected ECOSTRESS assets groups as
  two distinct overpasses. Atomic file receipts make retry safe without
  treating partial bytes as complete.
- Processed the **2026-03-27** candidate with **138,893** valid pixels and
  **95.45%** valid boundary coverage. Processed the **2026-04-07** candidate
  with **138,210** valid pixels and **94.98%** valid boundary coverage. Both
  remain non-promoted.
- Added a reusable independent-sensor comparison contract and onboarding gate.
  It checksum-binds every metadata file and array, aligns observations only for
  pairwise analysis, reports temperature offsets without applying corrections,
  and cannot grant automatic promotion.
- Generated four Landsat/ECOSTRESS comparisons. March 27 shows stronger
  spatial agreement: correlation **0.8286** against March 24 and **0.7708**
  against April 1, with hotspot Jaccard **0.5160** and **0.4341**. April 7 is
  materially weaker: correlation **0.3206–0.3712** and hotspot Jaccard
  **0.1256–0.1519**, alongside a roughly **−7.3 to −7.9 °C** raw offset. This
  disagreement is preserved for review rather than averaged away.
- Corrected the ECOSTRESS processor to reopen in-memory rasters read-only
  before reprojection, removing a Rasterio future-compatibility warning.

Pass 18 completes acquisition, strict QA/boundary masking, and automated
independent-sensor comparison. Stage 4 now waits on accountable technical and
local/domain interpretation reviews, especially investigation of the April 7
disagreement. Spectral, priority, Action Readiness, and scenario layers remain
non-promoted.

Verification after Pass 18: complete Python suite **415 passed**; Node
cross-city service contracts **21 passed**; focused acquisition, comparison,
onboarding, and catalog contracts **62 passed**; both processing reruns
completed without Rasterio warnings; Bengaluru onboarding reports independent
selection `prepared` and comparison `review_required`; diff whitespace checks
passed.

### Pass 19 — 2026-12-08

- Added a reusable, fail-closed independent-sensor review dossier with three
  immutable accountability gates: technical sensor/QA, local climate
  interpretation, and release scope/limitations. Named reviewer, date, and
  evidence are mandatory for every final decision; pending or rejected gates
  cannot be hidden.
- Kept review and release architecturally separate. The dossier always sets
  `promotionEligible: false`, even after all three reviews approve, so review
  cannot directly publish, fuse, or bias-correct sensor observations.
- Added a generic bounded NASA POWER capture for modeled hourly context. The
  transaction uses the registered city boundary centroid, a fixed provider and
  parameter allowlist, an 8 MiB response cap, exact-response checksums, and an
  explicit non-validation truth label.
- Removed the last Bengaluru-specific coupling from the review builder. It now
  resolves exactly one checksum-valid city receipt that covers every compared
  observation; missing, ambiguous, cross-city, incomplete, or modified context
  fails closed regardless of filename.
- Isolated the April disagreement without erasing it. March 27 ECOSTRESS was
  observed around **11.51 local solar time**, about **1.16 hours** from its
  nearest Landsat reference. April 7 was around **17.61**, about **7.27 hours**
  from a late-morning Landsat reference. NASA POWER reports roughly
  **76.78 W/m²** shortwave context for the April ECOSTRESS hour versus
  **981.67 W/m²** for the April 1 Landsat hour. These values support a
  time-of-day investigation, not a causal conclusion or correction.
- Integrated review status into the generic onboarding report and documented
  the same commands and decision boundaries for every city.

Pass 19 completes the automated review-preparation slice. Bengaluru remains a
thermal-only release with Stage 4 at `review_required`; all three accountable
review decisions remain pending, and spectral/action candidates remain
non-promoted.

Verification after Pass 19: complete Python/API suite **420 passed**; Node
cross-city service contracts **21 passed**; focused independent-sensor,
weather-context, and onboarding contracts **27 passed**; the live Bengaluru
review dossier validates as `review_required` with all three decisions pending;
the generic onboarding report exposes selection `prepared`, comparison
`review_required`, and review `review_required`; credential-artifact and diff
whitespace scans passed.

### Pass 20 — 2026-12-08

- Generated a deterministic reviewer-facing JSON and Markdown packet from the
  checksum-current independent-sensor dossier. It gives reviewers one concise
  evidence snapshot, preserves both March agreement and April disagreement,
  carries mandatory limitations and gate-specific prompts, and cannot supply
  identity, decisions, correction, fusion, or promotion.
- Added a reusable packet validator that binds the source dossier and rendered
  Markdown by SHA-256. Evidence or dossier drift now makes the review aid fail
  closed instead of leaving a stale document in circulation.
- Extracted component-wise candidate validation into a shared core module so
  CLI validation and release preflight use one implementation rather than
  duplicate geometry, field, truth-label, and boundary checks.
- Added the generic scoped spectral handoff preflight. It checksum-binds the
  boundary, candidate metadata, heatmap, cooling, Fiedler, Cheeger, Action
  Readiness, sensitivity, and persistence artifacts while forbidding any
  active-manifest mutation.
- Ran the handoff on Bengaluru. All four machine checks pass. The packet binds
  **7,691** aligned heatmap cells, **7,691** cooling cells, **7,691** Action
  Readiness cells, and **376** Cheeger cells. Geometry persistence passes and
  resolution sensitivity remains explicitly preserved for review.
- The resulting status is truthfully `blocked_preconditions`, with three
  explicit blockers: independent-sensor review, scale-sensitivity
  interpretation, and scoped spectral release review. `outputsPromoted` and
  `releaseEligible` remain false.
- Integrated both new states into the city-neutral onboarding report so every
  city uses the same review-packet and Stage 5 handoff contract.

Pass 20 completes every safe machine-executable slice before accountable
decisions. Bengaluru remains a thermal-only release. No candidate layer was
published, fused, corrected, or added to the active map manifest.

Verification after Pass 20: complete Python/API suite **424 passed**; Node
cross-city service contracts **21 passed**; focused reviewer-packet,
scoped-preflight, onboarding, and overlay contracts **30 passed**; live packet,
preflight, and onboarding validations passed; the onboarding next-step engine
now reports only the three actual accountability blockers; credential-artifact
and diff whitespace scans passed.

### Pass 21 — 2026-12-08

- Completed a root-cause analysis of the elapsed onboarding work. The dominant
  issue was semantic and architectural: workspace activation, external evidence
  acquisition, platform contract development, and scientific release review
  were presented as one onboarding task.
- Established a generic 30-minute activation SLO covering canonical identity,
  required legal scope, structural boundary validation, persistence, and a
  usable city boundary workspace. External providers, raster/graph processing,
  and accountable scientific review are explicitly asynchronous and excluded
  from the activation SLO.
- Added the shared `activationSla` runtime contract with four user milestones:
  workspace, scope and boundary, thermal evidence, and full-study release.
  Bengaluru correctly reports the workspace as activated while independent
  evidence and release reviews remain pending.
- Implemented the same activation semantics in Python and Node, added a focused
  `make validate-city-fast-path ONBOARD_CITY=<city-id>` operator check, and
  extended browser types and tests.
- Redesigned the onboarding status hierarchy so the usable milestone appears
  before the detailed scientific gate count. Thermal work is described as a
  background process and human review as review—not as application loading.
- Reused the existing responsive quick-link layout for milestones, avoiding a
  second layout system and keeping desktop, tablet, and mobile behavior
  consistent without increasing the global CSS budget.
- Documented the root causes, strict scope, time budget, failure behavior,
  background lane, and measurable success criteria in
  `CITY_ONBOARDING_30_MINUTE_RCA.md`.

Pass 21 changes the user contract, not the scientific standard: a city becomes
usable quickly, while higher-order evidence unlocks progressively and can never
be inferred from activation alone.

Verification after Pass 21: complete Python/API suite **426 passed**; focused
activation/onboarding suite **23 passed**; browser suite **86 passed across 24
files**; Node cross-runtime contracts **21 passed**; browser and server
TypeScript checks passed; the production/PWA build completed with 11 route
entries; Bengaluru's fast-path validator reports `activated` with a 30-minute
target while release remains `thermal_only`; diff and credential scans passed.
The final performance budget passes with application CSS at **269.8 KiB raw / 
53.8 KiB gzip**, below the enforced **270 KiB / 55 KiB** limits.
