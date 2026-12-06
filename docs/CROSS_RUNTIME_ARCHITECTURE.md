# Cross-runtime architecture contract

The local workspace and the deployed Vercel application must produce the same user-facing result. The deployed Python/FastAPI application is the canonical API. Local development now runs that same API behind Vite, so city definitions, package readiness rules, and rendering behavior are implemented once.

## Single sources of truth

- `data/city_catalog.json` defines city identity and canonical readiness metadata.
- `data/city_experience_catalog.json` defines packages, study cards, and starter scenarios.
- `data/artifact_catalog.json` defines artifact IDs and paths.
- `data/render_contract.json` defines browser rendering limits.

The deployed Python adapter (`api/` + `core/`) is authoritative. The Node adapter (`server/`) is retained only as a compatibility/test adapter and must not be used as the default local user-facing runtime. Runtime-specific fallback constants are compatibility safeguards only; they must not override valid catalog data.

## Rendering parity

Both map adapters must:

1. Return the same city map response fields.
2. Bound the initial overlay response to `maxApiOverlayFeatures`.
3. Lazy-load the complete overlay only after the map is ready.
4. Keep the complete overlay available as a downloadable/provenance artifact.
5. Use the same truth labels and limitations for observed, derived, and illustrative data.

This keeps local development, preview deployments, and production deployments predictable even when a city has very large GeoJSON artifacts.

## Readiness parity

A city is fully onboarded only when its package and required artifacts pass the shared validation contract. UI labels must come from the API's computed readiness state; they must not be inferred from city-name branches or stale presentation text.

## Change rule

Any change to a city package, API response, or rendering limit must be validated through the canonical Python API before deployment. Node compatibility tests may still run, but a passing Node check alone is not sufficient evidence for a release.
