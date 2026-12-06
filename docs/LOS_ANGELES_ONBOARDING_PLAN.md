# Los Angeles onboarding plan

Los Angeles is a bundled, technically validated package for coverage-constrained
investigation. The platform must not present its component-wise candidates as
citywide rankings or approved projects until the additional promotion gates
below pass.

## Current status (2026-12-03)

Los Angeles has a verified official municipal boundary and a registered,
source-backed observed-derived Landsat thermal composite. It is a three-scene
summer 2024 median with 99.765% valid coverage inside the municipal boundary.
Automated provenance, geometry, field, alignment, and scope checks pass. It is
validated for scoped investigation, not yet promoted as a citywide conclusion.

Current readiness is:

- Boundary: ready.
- Thermal metadata and observed-derived composite: registered and validated for
  scoped review; it remains land-surface temperature, not air temperature or
  personal exposure.
- Spectral bottleneck, cooling-access, Fiedler partition, and action-readiness
  overlays: registered, aligned, and passing automated geometry, field, and
  component-scope checks.
- UI/API integration: complete; the shared onboarding contract reports
  `ready: true` and `evidenceScope: coverage_constrained_review`.
- Citywide promotion: pending local/domain review, sensitivity testing, and an
  approved treatment for disconnected or unavailable thermal pixels.

## Release objective

Create a reproducible Los Angeles city package that can be opened from the
Cities UI, inspected through the same onboarding pipeline, and promoted only
when boundary, thermal, spectral, action-readiness, provenance, and deployment
checks all pass.

The implementation is deliberately city-neutral: the city catalog supplies
identity, the map-layer manifest supplies registered geography, the package
manifest supplies provenance, and the shared onboarding contract computes
readiness. No Los Angeles-specific branching should be added to the UI or API.

## User flow

1. Open **Cities** and select **Los Angeles**.
2. Confirm the card says **Ready** and choose **Open city**.
3. Review the authoritative municipal boundary and its provenance.
4. Review the boundary preview, feature count, geometry type, and coordinate
   extent; save only after validation succeeds.
5. Use the same city pipeline to verify identity, geographic envelope, and
   boundary registration.
6. Review the registered evidence package and its provenance metadata.
7. Inspect the thermal input package and its coverage limitations.
8. Inspect the bottleneck, cooling-access, Fiedler, and Cheeger seam layers.
9. Verify the explicit action-readiness GeoJSON layer and its aligned
   graph-cell and cooling-access sources needed for deterministic derivation.
10. Re-run the pipeline and trust audit. The release gate remains held until
    every required check is ready.

The UI must show scope honestly. A technically validated package supports
evidence-led investigation within its verified coverage and component scope;
it does not imply a citywide causal conclusion or approved project.

## Required package structure

```text
data/cities/los-angeles/
├── boundary/
│   └── municipal_boundary.geojson
├── metadata/
│   ├── map_layers.json
│   ├── source_manifest.json
│   └── thermal_sources.json
├── overlays/
│   ├── cheeger_bottleneck.geojson
│   ├── cooling_access.geojson
│   └── action_readiness.geojson       # explicit, or use aligned graph sources
├── thermal/
│   └── processed/                      # only registered, release-ready arrays
└── guides/
    └── study_guide.md
```

`map_layers.json` is the geographic source-of-truth. It must declare the
boundary, Cheeger layer, cooling-access layer, thermal metadata, and either an
explicit action-readiness layer or both aligned graph-cell and cooling-access
layers. All paths must stay inside `data/cities/los-angeles/`.

## Evidence requirements

### Boundary

- Prefer an official City of Los Angeles or Los Angeles County source, with the
  jurisdiction clearly documented.
- Record publisher, URL, retrieval date, CRS, license, and SHA-256 hash.
- Confirm the geometry is the intended municipal study boundary, not the
  county, metro area, service area, or a dissolved planning region.
- Validate geometry, non-empty features, finite coordinates, and expected
  bounds before registration.

### Thermal

- Use source-backed Landsat Collection 2 Level-2 surface-temperature inputs or
  another explicitly documented source.
- Record scene IDs, acquisition dates, QA/masking rules, resolution, units,
  coverage, and processing version.
- Label the result as observed-derived land-surface temperature. It is not air
  temperature, personal exposure, or a live sensor feed.
- Keep candidate arrays outside the promoted package until QA and provenance
  review are complete.

### Spectral overlays

- Produce boundary-clipped Cheeger bottleneck and cooling-access GeoJSON layers
  from the same declared analysis package.
- Preserve stable feature IDs and required numeric score fields.
- Document graph construction, connected components, normalization, and any
  unavailable pixels or cells.
- Do not fill missing geography with synthetic cells.

### Action readiness

- Prefer an original registered action-readiness artifact when one exists.
- Otherwise derive it only from aligned graph-cell temperature and
  cooling-access sources using the shared documented formula.
- Mark it as a derived investigation signal, not a project site, forecast, or
  approved intervention.
- Never densify, resample, or invent action cells to make Los Angeles look like
  another city.

## Readiness gates

The current package is `ready` for scoped review when all of these are true:

- Catalog identity, CRS, aliases, and expected bounds are valid.
- Boundary exists, is readable, and passes geometry validation.
- Artifact-catalog registration and source manifest are valid and reproducible.
- Thermal metadata exists and every referenced release file is present and
  tracked for deployment.
- Cheeger and cooling-access overlays are valid FeatureCollections with usable
  geometry and score fields.
- Action readiness is explicit or deterministically derivable from aligned
  sources.
- All registered assets are present in the local build; the final deployment
  asset and hosting-include gate remains pending.
- Trust audit and limitations are visible in the UI.

These gates are now satisfied for scoped review. Citywide promotion requires
the additional scientific and domain-review gates below.

## Implementation checklist

- [x] Los Angeles catalog preset is present and marked ready for scoped review.
- [x] Los Angeles starter appears in the shared Cities onboarding UI.
- [x] Boundary upload uses the shared validation and preview flow.
- [x] Data registration uses the shared four-role upload contract.
- [x] Readiness is computed by the generic onboarding contract.
- [x] Deployment asset validation is catalog-driven and reusable.
- [x] Obtain and review the authoritative Los Angeles boundary source.
- [x] Register the thermal candidate and provenance metadata.
- [x] Generate and QA component-level spectral overlay candidates.
- [x] Run the reusable candidate validator for geometry, scope, fields, and
  non-promotion.
- [x] Derive the action-readiness candidate from aligned thermal and
  cooling-access candidates.
- [x] Surface validated candidate evidence in the shared onboarding UI with an
  explicit coverage-constrained scope.
- [x] Integrate thermal, Cheeger, cooling-access, Fiedler, and action-readiness
  candidates into the scoped-review map payload.
- [x] Make generic readiness resolve from the canonical map-layer manifest,
  independent of artifact filenames.
- [x] Pass Python contracts, web tests, TypeScript validation, and production
  build checks.
- [ ] Review and promote the spectral overlays as registered production layers.
- [ ] Complete multi-parameter and multi-date sensitivity analysis.
- [ ] Complete local/domain review of the graph interpretation and coverage
  caveats.
- [ ] Approve and document a policy for disconnected or unavailable pixels.
- [ ] Run the full release and deployment checks before citywide promotion.

## Definition of done

Los Angeles is currently fully integrated for scoped investigation when the UI
can open the city, display the registered boundary and all evidence layers,
show the source and limitations for each layer, pass the server onboarding
contract, pass the cross-runtime contract, and pass the deployment asset gate
from a clean checkout.

Citywide promotion is a separate release state. It requires stable results
under sensitivity analysis, independent evidence comparison, local/domain
review, and an approved treatment for disconnected or unavailable pixels.
