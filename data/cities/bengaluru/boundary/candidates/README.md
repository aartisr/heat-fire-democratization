# Quarantined Bengaluru boundary candidates

Place unmodified candidate KML or GeoJSON files here only for inspection. A
file in this directory is **not registered evidence** and must never be linked
from `city_catalog.json` or `metadata/map_layers.json`.

For the currently researched GBA KML candidate, run:

```bash
PYTHONPATH=. .venv/bin/python scripts/inspect_city_boundary_candidate.py \
  --city-id bengaluru \
  --input data/cities/bengaluru/boundary/candidates/<source-file>.kml \
  --expected-area-km2 686.82 \
  --area-tolerance-pct 5 \
  --geojson-output data/cities/bengaluru/boundary/candidates/<source-file>.candidate.geojson
```

The command reports the immutable-source checksum, geometry types, WGS84
bounds, equal-area surface area, topology errors, and area-envelope result.
Converted output remains marked `candidateOnly` and is not promotion-eligible.

Before promotion, independently record and verify:

- publisher and direct source URL;
- notification or dataset version;
- retrieval timestamp and SHA-256 checksum;
- license or redistribution terms;
- source CRS and any transformation;
- agreement with the authoritative GBA viewer and legal boundary description;
- topology, feature semantics, area, and expected geographic bounds; and
- reviewer and approval decision.

Record those decisions in `metadata/boundary_promotion.json`, then run:

```bash
PYTHONPATH=. .venv/bin/python scripts/validate_city_boundary_promotion.py \
  --city-id bengaluru
```

The validator is fail-closed and read-only. A passing `contractValid` result
for a `blocked` record does not mean the candidate is promotion-eligible.
