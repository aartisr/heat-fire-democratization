# Houston thermal inputs

Houston currently has a source-backed Landsat Collection 2 scene inventory, a
bounded coverage diagnostic, and a review-only three-scene candidate composite.
No processed thermal surface is registered or exposed as observed heat yet.

The inventory and diagnostic are documented in
`metadata/source_manifest.json`. The candidate is a per-pixel median of
QA-valid Celsius land-surface-temperature values from three explicit scenes;
it remains outside the active map until canonical thermal metadata, overlay
contracts, and review gates pass.
