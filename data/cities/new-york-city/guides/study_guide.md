# New York City composite study guide

This package uses five QA-masked Landsat Collection 2 Level-2 surface-temperature
scenes acquired from 2024-08-26 through 2024-09-04. A per-cell median composite
has valid temperature for 99.594% of the registered municipal boundary.

The temperature layer is observed-derived land-surface temperature. It is not
air temperature, personal exposure, or a seasonal average.

The Cheeger layer is computed separately for connected valid graph components.
Components are never bridged across missing QA pixels. It therefore shows
component-level structural bottlenecks, not one citywide cut.

The cooling layer is a graph-derived linkage proxy to inferred low-temperature
sinks. It does not measure cooling centers, air-conditioning availability,
walkability, shade, or safe access. Use it as an investigation prompt alongside
local knowledge and verified public-access data.

The package preserves scene dates, valid-scene counts, coverage, source
provenance, and limitations so every map claim can be audited.
