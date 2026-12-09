# Bengaluru city package

Status: **promoted coverage-constrained city package**.

This directory is the evidence-controlled onboarding workspace for Bengaluru.
It contains a reviewed, registered Greater Bengaluru Area boundary, a promoted
observed Landsat thermal source, and active component-wise spectral, cooling,
Fiedler, and action-readiness layers.

Before adding data, complete `metadata/jurisdiction_decision.json`. Bengaluru
is governed through the Greater Bengaluru Authority and five city
corporations, so a legacy BBMP, district, metropolitan, corporation, or ward
boundary must not be presented as a different jurisdiction.

Rules:

- preserve source files and provenance before transforming them;
- register only files that exist and pass the shared validators;
- never copy another city's evidence into this package;
- keep the active manifest and release record checksum-bound; and
- leave unknown measurements unavailable rather than substituting defaults.

Release limits:

- `metadata/boundary_promotion.json` records three accountable approvals, and
  `metadata/boundary_registration.json` checksum-binds the canonical boundary;
- `metadata/thermal_acquisition_plan.json` is `processing_approved` for the
  locally reviewed March–May 2026 window and checksum-bound top-ranked scene;
- `thermal/scene_inventory.json` references 11 USGS Landsat candidates and 43
  NASA ECOSTRESS candidates with exact raw-response hashes; and
- `thermal/qa/landsat_boundary_qa.json` ranks nine readable scenes after
  QA_PIXEL and QA_RADSAT exclusions; and
- the promoted thermal footprint covers 99.911% of the registered boundary;
  missing pixels remain unavailable;
- graph metrics remain component-wise and must not be reported as citywide
  aggregate values; and
- action-readiness remains an evidence-linked planning signal, not an approved
  project site or impact forecast.

See `docs/BENGALURU_ONBOARDING_PLAN.md`,
`docs/BENGALURU_ONBOARDING_PROGRESS.md`, and `guides/study_guide.md`.
