# City-Agnostic Architecture Contract

This repository treats a city as a capability-bearing data profile, not as a branch in application logic. Boston is the current bundled evidence package; it is not a universal fallback for other cities.

## Core design

1. **Canonical identity**
   City IDs are normalized before they reach a service. Aliases such as `nyc`, `new-york`, and `new-york-city` resolve to one stable key. Unknown names remain explicit keys and are not silently converted to Boston.

2. **Capability-based behavior**
   Services ask whether a city has a registered boundary, spectral bundle, cooling overlay, bottleneck overlay, or thermal input. They do not ask whether the city name is Boston. The TypeScript service boundary is in `server/cityData.ts`; the Python scientific boundary is in `core/city_experience.py` and `core/cities.py`.

3. **Artifact registry**
   A city package is a set of typed artifact references. Paths are resolved through safe repository-path helpers and checked for existence before a feature is marked ready. This prevents a profile from claiming that a missing file is usable.

4. **Graceful capability states**
   A city without a complete package returns an explicit empty/unavailable response with provenance and next steps. It never receives another city's geometry, graph cells, thermal arrays, or study claims.

5. **Adapters at the boundary**
   Map rendering, heat-sink analysis, thermal status, mitigation baselines, and OSM graph synthesis consume city IDs and registered capabilities. The UI can therefore add a city selector without changing the mathematical services.

6. **Composable HTTP composition**
   The Node adapter exposes `createApp()` separately from process startup. This keeps route composition testable in memory and prevents importing the server from starting a listener. Production startup is a thin adapter around the composed application.

## Extension points

To onboard a new city:

- add the canonical profile and aliases to the city catalog on both runtime boundaries;
- register the city's artifacts and package contract;
- validate its boundary envelope and CRS;
- register only the overlays actually produced by the pipeline;
- expose the package through the city-experience/readiness endpoints;
- add a city contract test asserting that missing capabilities produce safe empty responses;
- add the city-specific data-quality and provenance documentation.

The detailed New York City checklist is in [`NEW_YORK_CITY_ONBOARDING_PLAN.md`](NEW_YORK_CITY_ONBOARDING_PLAN.md).

## Invariants enforced by tests

- planning strategy selection is independent of city name;
- OSM synthesis uses the selected city's envelope, or requires an explicit bbox for an unknown city;
- a city without a registered spectral bundle has zero cells and `available: false`;
- mitigation baselines are keyed by city and do not claim a missing cooling artifact;
- Boston's existing compatibility endpoint remains available, but delegates to the generic implementation;
- the TypeScript/Python builds and the complete test suite must pass before deployment.
- Node HTTP contracts are exercised without binding a network port, covering catalog exposure, neutral defaults, upload onboarding, artifact uniqueness, and cross-city isolation.

## Intentional city-specific content

Boston filenames, guides, fixtures, and pilot copy remain because they describe the current evidence package. They are data/content identifiers, not service-selection logic. New city packages should follow the same artifact contract with their own provenance and should not be copied into Boston-named structures.
