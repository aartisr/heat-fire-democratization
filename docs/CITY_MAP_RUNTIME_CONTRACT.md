# City map runtime contract

Each city owns one map manifest at `data/cities/<city-id>/metadata/map_layers.json`.
The manifest is the source of truth for map-layer paths and canonical fields:

- municipal boundary
- Cheeger priority overlay
- cooling-access overlay
- optional action-readiness overlay
- optional graph input overlay (the resolution used by spectral analysis; it may
  intentionally differ from a denser display surface)
- thermal metadata

The Node development server and the Python API are runtime adapters. They may
use different language-specific loaders, but neither should hard-code a city
layer path when the manifest is available. This keeps the artifact contract
centralized while allowing the research pipeline and web runtime to evolve
independently.

When onboarding a city, add its manifest first, validate every referenced file,
then register the manifest in the city artifact catalog. A new overlay should
be added to the manifest and its runtime schema—not copied into separate
hard-coded path lists.

Artifact identity is defined separately in `data/artifact_catalog.json`. This
catalog is consumed by both the Python research runtime and the Node web
runtime; package and experience definitions refer to artifact IDs rather than
duplicating file paths. Legacy in-code catalogs remain only as a safe fallback
when the shared file is unavailable.

The `coolingAccess` layer is the user-facing display surface. The optional
`graphCoolingAccess` layer is the explicit analysis input for the heat-sink
graph. Keeping those roles separate prevents a high-resolution display grid
from being accidentally fed into an expensive all-pairs graph calculation.
Base map requests must remain lightweight; interactive spectral analysis is
served by its dedicated endpoint.
