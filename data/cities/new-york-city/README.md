# New York City evidence package

This directory is the canonical city-scoped home for New York City study and
onboarding artifacts. The registered package is ready with limitations under
the shared city-onboarding contract; it is not a claim of a fully calibrated
intervention or health-impact study.

- `sources/` contains source-backed geographic inputs.
- `context/` contains published contextual indicators kept separate from derived graph scores.
- `metadata/source_manifest.json` records provenance and processing limits.
- `thermal/`, `overlays/`, and `guides/` contain registered artifacts only when
  their inputs and derivations pass the city onboarding contract.

The thermal directory contains a real, processed Landsat summer-2024 scene and
an official NASA ECOSTRESS granule inventory. Before processing another Landsat
scene, run:

```bash
make check-landsat-scene SCENE_ID=LC08_L2SP_013032_20240827_20240831_02_T1_ST
```

The preflight checks both the surface-temperature and `QA_PIXEL` assets. A
STAC metadata record is not treated as a downloadable raster; authentication,
HTTP content type, and both required assets must pass before a thermal array is
created.

The registered NYC Landsat output is observed land-surface temperature, not air
temperature or personal exposure. ECOSTRESS remains optional metadata-only
context until NASA Earthdata authorization and QA validation are complete; it
is not required for the current NYC registration.

The earlier diagnostic component-wise outputs are retained under
`overlays/componentwise_landsat_2024_candidate/`. The registered component-wise
surfaces are under `overlays/landsat_composite_2024/`; they are not a single
citywide heat, cooling-access, or intervention ranking. The
cooling layer uses graph linkage to inferred low-temperature sinks; it does not
measure cooling centers, air-conditioning availability, walkability, or safe
access.

The registered full-study package uses the five-scene composite outputs under
`overlays/landsat_composite_2024/` and the manifest at
`metadata/package_manifest.json`.
