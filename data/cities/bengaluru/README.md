# Bengaluru city package

Status: **boundary registered; thermal candidate under review**.

This directory is the evidence-controlled onboarding workspace for Bengaluru.
It now contains a reviewed, registered Greater Bengaluru Area boundary and a
checksum-bound thermal scene-metadata inventory. It still contains no promoted
thermal surface, spectral overlay, cooling-access layer, or action-readiness
output.

Before adding data, complete `metadata/jurisdiction_decision.json`. Bengaluru
is governed through the Greater Bengaluru Authority and five city
corporations, so a legacy BBMP, district, metropolitan, corporation, or ward
boundary must not be presented as a different jurisdiction.

Rules:

- preserve source files and provenance before transforming them;
- register only files that exist and pass the shared validators;
- never copy another city's evidence into this package;
- do not create `metadata/map_layers.json` until its declared assets exist;
- keep candidate outputs review-only until the promotion gates pass; and
- leave unknown measurements unavailable rather than substituting defaults.

Current gates:

- `metadata/boundary_promotion.json` records three accountable approvals, and
  `metadata/boundary_registration.json` checksum-binds the canonical boundary;
- `metadata/thermal_acquisition_plan.json` is `processing_approved` for the
  locally reviewed March–May 2026 window and checksum-bound top-ranked scene;
- `thermal/scene_inventory.json` references 11 USGS Landsat candidates and 43
  NASA ECOSTRESS candidates with exact raw-response hashes; and
- `thermal/qa/landsat_boundary_qa.json` ranks nine readable scenes after
  QA_PIXEL and QA_RADSAT exclusions; and
- `thermal/candidates/landsat-2026-04-01/` contains the validated, explicitly
  non-promoted candidate. It is not yet a map layer or city heat claim.

See `docs/BENGALURU_ONBOARDING_PLAN.md`,
`docs/BENGALURU_ONBOARDING_PROGRESS.md`, and `guides/study_guide.md`.
