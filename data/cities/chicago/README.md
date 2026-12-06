# Chicago evidence package

This directory is the canonical city-scoped home for Chicago study and
onboarding artifacts. Chicago is registered as a ready-with-limitations,
component-wise study package.

- `boundary/municipal_boundary.geojson` is the official City of Chicago
  municipal boundary downloaded from the City Data Portal.
- `sources/chicago_city_boundary.geojson` preserves the source geometry before
  promotion into the canonical boundary path.
- `metadata/boundary_provenance.json` records the source URL, retrieval date,
  CRS, observed WGS84 bounds, checksum, and limitations.
- `thermal/landsat_summer_2024_scene_inventory.json` records 30 candidate
  official Landsat scenes for the Chicago envelope.
- `thermal/processed/landsat_summer_2024_multi_scene_candidate/` contains a
  five-scene, QA-masked surface-temperature composite with 99.78% valid
  coverage against the municipal boundary.
- `metadata/thermal_sources.json` and `metadata/source_manifest.json` record
  the thermal source, scene IDs, checksums, and limitations.
- `context/`, `guides/`, `metadata/`, `overlays/`, `sources/`, and `thermal/`
  follow the same city-package layout used by the Boston and New York City
  packages. Additional evidence should only be added after its source and
  validation contract are documented.

The promoted overlays in `overlays/landsat_summer_2024_componentwise/` are
derived from the observed Landsat composite. They describe connected thermal
components and inferred low-temperature-sink linkages; they are not a single
citywide heat ranking, an air-temperature field, a personal exposure model,
or verified cooling infrastructure.

The boundary is a geographic scope input. It is not a heat measurement,
cooling-access surface, or intervention result.
