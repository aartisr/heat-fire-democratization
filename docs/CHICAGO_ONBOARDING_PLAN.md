# Chicago onboarding plan

## Purpose

This plan makes Chicago a self-serve, evidence-gated city package. A user
should be able to start at `/cities`, choose Chicago, upload the municipal
boundary in the browser, add the remaining evidence files through the city
workspace, and see exactly what is verified before Chicago is released for a
full study.

The UI must never turn a missing dataset into a success state. A file can be
uploaded and schema-validated without being described as a heat finding,
health-risk estimate, or intervention effect.

## Current package state

Chicago has a source-backed municipal boundary at
`data/cities/chicago/boundary/municipal_boundary.geojson`. The source copy is
preserved at `data/cities/chicago/sources/chicago_city_boundary.geojson`, with
provenance and validation records in `metadata/`. The source is the [City of
Chicago Data Portal Boundaries - City dataset](https://data.cityofchicago.org/Facilities-Geographic-Boundaries/Boundaries-City/ewy2-6yfk).

The city package has the same directory layout as the Boston and New York
packages:

```text
data/cities/chicago/
├── boundary/     # promoted WGS84 municipal geometry
├── context/      # published contextual indicators, when supplied
├── guides/       # plain-language interpretation guides
├── metadata/     # provenance, validation, manifests, source metadata
├── overlays/     # derived graph and action-readiness layers
├── sources/      # source-preserved downloads
└── thermal/      # thermal inventories, arrays, and QA reports
```

## User journey: 0 to 100

The progress bar is based on seven server-checked gates. It is not a claim
that the data are scientifically sufficient beyond the checks described here.

1. **City profile and envelope** — Chicago identity, expected bounds, and
   catalog metadata are loaded.
2. **Boundary** — the user selects Chicago and uploads a valid GeoJSON
   `Feature` or `FeatureCollection`. The browser previews the geometry type and
   feature count; the server records the boundary for the current workspace.
3. **Artifact bundle** — the user uploads a JSON manifest describing the local
   evidence package.
4. **Thermal inputs** — the user uploads a JSON or CSV thermal/input inventory
   with source, date, units, CRS, QA, and coverage information.
5. **Bottleneck overlay** — the user uploads a validated GeoJSON overlay.
6. **Cooling-access overlay** — the user uploads a validated GeoJSON overlay.
7. **Action readiness and release** — all prior evidence is present, the
   action-readiness surface is declared, and the release gate becomes ready.

The UI provides a separate upload control for each evidence role. It also
shows the saved registration state after navigation or refresh, and the
pipeline links directly to the next data-registration step.

## UI workflow

1. Open **Cities**.
2. Search for **Chicago** or select the Chicago starter.
3. Select **Upload GeoJSON**, choose the boundary file, and confirm the
   browser-side preview.
4. Select **Save city**. The Chicago pipeline should immediately show the
   boundary gate as verified.
5. Open **Continue data registration** from the pipeline.
6. Upload one file for each of the four evidence roles. The server validates
   JSON syntax and requires GeoJSON structure for the two overlay roles.
7. Recheck the pipeline. The percentage increases only when the server has
   accepted the corresponding artifact.
8. Resolve every warning and blocking issue before treating Chicago as ready.

Manual repository paths remain available for maintainers, but ordinary users
do not need a shell, a local file copy, or a path string to complete the
workflow. Uploaded files are written into the city package under `thermal/`,
`metadata/`, or `overlays/`, and `metadata/ui_upload_manifest.json` records
the role-to-file mapping so the UI can restore the state after a server
restart.

## File contracts

### Boundary

- GeoJSON `Feature` or `FeatureCollection`.
- WGS84 longitude/latitude coordinates for browser interchange.
- Geometry must fall within the Chicago catalog envelope.
- Preserve source and promoted copies separately.

### Thermal/input inventory

JSON or CSV must document, at minimum: publisher, source URL, acquisition
date, product, units, resolution, CRS, QA/cloud-mask method, processing
method, and missing-coverage behavior. Surface temperature must not be
labelled as air temperature or individual exposure.

### Artifact bundle

JSON manifest containing stable artifact names, roles, source references,
generation method, checksums, and limitations. The manifest is evidence of
package organization, not independent scientific validation.

### Bottleneck and cooling overlays

Each must be a non-empty GeoJSON `Feature` or `FeatureCollection` generated
from the same declared Chicago study scope. Their properties and spatial
support must be documented in the artifact manifest. Cooling access is a
derived or service-access surface; it must not be presented as measured human
access without the necessary network, hours, accessibility, and uncertainty
inputs.

## Release levels

| Level | UI status | User-visible capability | Prohibited claim |
| --- | --- | --- | --- |
| Chicago-0 | Needs boundary | Select city and upload boundary | No local heat or cooling result |
| Chicago-1 | Boundary registered | Inspect scope and upload evidence | No complete study claim |
| Chicago-2 | Evidence staged | Review registered inputs and limitations | No causal intervention effect |
| Chicago-3 | Ready for full study | Enter the full study workflow | No guarantee of safety, health impact, or procurement outcome |

## Maintainer acceptance checklist

- [ ] Boundary source URL, retrieval date, checksum, CRS, and bounds are in
  `metadata/boundary_provenance.json`.
- [ ] `scripts/validate_city_boundary.py` passes for Chicago.
- [ ] The city catalog and artifact catalog both list Chicago’s canonical
  boundary.
- [ ] The UI accepts a browser-uploaded boundary and shows it as verified.
- [ ] The UI accepts the four evidence uploads and persists their registration
  for the active workspace.
- [ ] A refresh restores the saved upload state.
- [ ] The onboarding contract reports 100% only when all required gates pass.
- [ ] Thermal, spectral, and action-readiness claims remain distinct in copy
  and metadata.
- [ ] Any future Chicago package is validated through the Node and Python
  contract tests before release.
