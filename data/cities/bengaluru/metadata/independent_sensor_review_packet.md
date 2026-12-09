# bengaluru independent-sensor review packet

> Review aid only. This packet cannot approve, fuse, correct, or promote evidence.

## Evidence snapshot

- Dossier status: `review_required`
- Comparison report: `data/cities/bengaluru/metadata/independent_sensor_comparison.json`
- Boundary: `data/cities/bengaluru/boundary/municipal_boundary.geojson`
- Weather context: `data/cities/bengaluru/thermal/provider_responses/nasa-power-20260324-20260407_receipt.json`

## Automated findings to inspect

### 2026-03-27T06:20:07.846Z

- Nearest reference: `2026-03-24T05:10:48.035789Z`
- Local-solar separation: **1.156 hours**
- Boundary coverage: **95.45%**
- Spatial correlation: **0.8286**
- Relative-hotspot Jaccard: **0.5160**
- Raw mean offset: **2.60 °C** (not a correction)
- Disagreement investigation required: **false**
- Automated note: Spatial anomalies and relative hotspots meet the diagnostic agreement markers; accountable review is still required.

### 2026-04-07T12:26:24.222Z

- Nearest reference: `2026-04-01T05:10:29.665872Z`
- Local-solar separation: **7.265 hours**
- Boundary coverage: **94.98%**
- Spatial correlation: **0.3712**
- Relative-hotspot Jaccard: **0.1519**
- Raw mean offset: **-7.29 °C** (not a correction)
- Disagreement investigation required: **true**
- Automated note: Spatial agreement is weak or hotspot overlap is low; acquisition time, QA distribution, weather context, and sensor response must be investigated before any release decision.

## Required accountable decisions

### `technical_sensor_and_qa` — pending

Confirm product identity, QA masks, boundary coverage, spatial alignment, and that reported disagreement remains visible.

Record a final decision only with a named reviewer, ISO date, and evidence reference.

### `local_climate_interpretation` — pending

Assess acquisition time, radiation and weather context, seasonality, sensor response, and locally meaningful omissions.

Record a final decision only with a named reviewer, ISO date, and evidence reference.

### `release_scope_and_limitations` — pending

Approve or reject the exact public claims, scope, labels, and limitations; do not infer automatic fusion, correction, or promotion.

Record a final decision only with a named reviewer, ISO date, and evidence reference.

## Mandatory limitations

- Acquisitions differ in date, local time, sensor response, and spatial resolution.
- Temperature offsets are reported but never applied as automatic corrections.
- Hotspots are relative within each aligned acquisition, not fixed hazard thresholds.
- This report requires technical and local/domain review and cannot release spectral, priority, action, or scenario layers.
- Local solar time is longitude-derived context, not a substitute for weather or field observations.
- Automated agreement markers organize review; they are not scientific acceptance thresholds.

## Integrity

- Source dossier SHA-256: `fcd8d2b5ea3d6eabfc44b5d580a1954323717f970881b7bd1fb8a26909dda28e`
- Regenerate this packet whenever the dossier or linked evidence changes.
