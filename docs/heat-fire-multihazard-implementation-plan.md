# Heat–Fire Multihazard Resilience Implementation Plan

## 1. Purpose

Extend `heat-fire-democratization` from a tract-scale heat-resilience planning
proxy into an auditable multihazard decision-support system that can represent:

- wind direction and speed;
- smoke concentration and plume uncertainty;
- fuel continuity and fire-spread susceptibility;
- active and modeled fire perimeters;
- road, sidewalk, and transit networks;
- traffic speed, congestion, and closures; and
- real cooling-center and shelter capacity.

The system should help users compare where heat, smoke, fire exposure, and
limited refuge access overlap. It must not issue evacuation orders, predict
fire behavior operationally, or replace incident-command systems, emergency
management, public-health guidance, or local community knowledge.

## 1A. Execution sequence

Implementation will proceed as a contract-first, thin-vertical-slice sequence:

1. **Foundation and governance** — define schemas, provenance, truth status,
   freshness behavior, synthetic fixtures, attribution, and safety language.
2. **Core multihazard engine** — implement hazard normalization, network edges,
   route penalties, refuge capacity, reachability, and seeded uncertainty.
3. **First UI vertical slice** — expose the engine through the Explorer
   Resilience Lens using deterministic fixtures and visible proxy labels.
4. **Scenario Lab** — add baseline/stress-test comparisons and user-controlled
   closure, smoke, wind, perimeter, traffic, and capacity assumptions.
5. **Real source adapters** — connect authoritative feeds only after the
   contracts and synthetic scenarios are stable.
6. **Validation and release gate** — run unit/property/scenario/accessibility
   tests, partner review, provenance review, and safety-language review.

The UI does not wait for every future data adapter. Once the core result
contract is stable, a small end-to-end UI slice is implemented immediately so
that the model can be judged for comprehension before live-data integration.

## 2. Design principles

1. **Evidence before inference.** Every layer carries source, timestamp,
   spatial resolution, processing method, quality flags, and limitations.
2. **Separate observations from proxies.** Observed smoke, modeled smoke,
   inferred fuel, planning closures, and synthetic demonstrations must never be
   displayed as equivalent evidence.
3. **Use the right graph for the decision.** Tract graphs remain useful for
   screening; roads, sidewalks, and shelters are required for route and
   capacity analysis.
4. **Prefer scenario comparison over false precision.** Results should show
   baseline, intervention, and disruption cases with uncertainty intervals.
5. **Fail safely.** Missing, stale, contradictory, or low-quality data should
   reduce capability and confidence rather than silently generate a stronger
   claim.
6. **Keep the math inspectable.** Equations, parameters, seeds, versions, and
   data lineage should be available from the interface and exported reports.
7. **Preserve attribution.** Continue crediting Urban Heat Democratization and
   Aarti S Ravikumar in [`ATTRIBUTION.md`](../ATTRIBUTION.md). If source code is
   copied, preserve the original MIT notice and identify the adapted files.

## 3. Target architecture

```text
authoritative observations and forecasts
        ↓
source adapters + validation + timestamp alignment
        ↓
canonical hazard layers
        ↓
multimodal graph builder
  roads / sidewalks / transit / shelters / tracts
        ↓
edge and node penalties
  heat / smoke / wind / fuel / fire / traffic / capacity
        ↓
scenario engine
  access / bottlenecks / reachability / unmet demand / reliability
        ↓
map layers + simulator + explainable report + provenance panel
```

Recommended project boundaries:

```text
src/core/domain/
  heat-fire-resilience.ts       existing tract graph and percolation baseline
  multihazard-model.ts          hazard fusion and scenario orchestration
  hazard-normalization.ts       units, temporal alignment, confidence
  road-network.ts               graph construction and routing primitives
  shelter-capacity.ts           destination capacity and assignment logic
  uncertainty.ts                seeded scenarios and interval summaries

src/core/ports/
  hazard-repository.port.ts
  mobility-repository.port.ts
  shelter-repository.port.ts

src/server/adapters/
  memory-hazard.repository.ts   deterministic demonstration adapter
  file-hazard.repository.ts     local GeoJSON/CSV/JSON adapter
  live-hazard.repository.ts     future authenticated provider adapter

src/shared/schemas/
  multihazard.ts                Zod contracts shared by API and UI
```

## 4. Canonical data contracts

All external data should be converted into versioned internal records before
entering the model.

### 4.1 Hazard layer

```ts
type HazardLayer = {
  id: string;
  cityId: CityId;
  hazard: 'wind' | 'smoke' | 'fuel' | 'fire_perimeter' | 'traffic';
  geometryType: 'raster' | 'point' | 'line' | 'polygon' | 'network';
  sourceLabel: string;
  sourceUrl?: string;
  observedAt: string;
  validUntil?: string;
  spatialResolution?: string;
  units: string;
  truthStatus: 'observed' | 'modeled' | 'derived' | 'planning_proxy' | 'synthetic_fixture';
  confidence: number;
  qualityFlags: string[];
  artifactHash?: string;
};
```

### 4.2 Wind field

Represent wind as a vector field or time-indexed regional values:

```ts
type WindObservation = {
  lat: number;
  lng: number;
  observedAt: string;
  speedMps: number;
  directionDegFrom: number;
  gustMps?: number;
  confidence: number;
};
```

Normalize direction carefully. Meteorological direction is the direction wind
comes from; route and plume calculations need the direction it travels toward.

### 4.3 Smoke field

Use PM2.5 concentration or a clearly labeled smoke index. Do not combine PM2.5,
AQI, and visibility into one number without a documented conversion.

```ts
type SmokeCell = {
  cellId: string;
  observedAt: string;
  pm25UgM3?: number;
  smokeIndex?: number;
  sourceKind: 'sensor' | 'forecast' | 'satellite' | 'derived';
  confidence: number;
};
```

### 4.4 Fuel and fire perimeter

Fuel should be represented as susceptibility, not a claim that ignition will
occur:

```ts
type FuelCell = {
  cellId: string;
  fuelClass: string;
  fuelLoadIndex: number;
  drynessIndex?: number;
  continuityIndex: number;
  confidence: number;
};

type FirePerimeter = {
  id: string;
  observedAt: string;
  validAt?: string;
  status: 'active' | 'contained' | 'historic' | 'scenario';
  geometry: GeoJSON.Polygon | GeoJSON.MultiPolygon;
  confidence: number;
  sourceLabel: string;
};
```

### 4.5 Road and pedestrian network

Each edge needs both geometry and operational attributes:

```ts
type MobilityEdge = {
  id: string;
  from: string;
  to: string;
  mode: 'road' | 'sidewalk' | 'trail' | 'transit';
  lengthM: number;
  baselineSpeedMps?: number;
  observedSpeedMps?: number;
  lanes?: number;
  capacityPeoplePerHour?: number;
  closed: boolean;
  accessibilityFlags: string[];
};
```

The first release should use a deterministic local network fixture. A future
provider adapter may supply current closures and traffic, but provider outages
must fall back to an explicitly stale or unavailable state.

### 4.6 Shelter and cooling capacity

```ts
type RefugeSite = {
  id: string;
  name: string;
  kind: 'cooling_center' | 'shelter' | 'hospital' | 'community_site';
  lat: number;
  lng: number;
  capacityPeople: number;
  availableCapacityPeople: number;
  operatingStatus: 'open' | 'scheduled' | 'closed' | 'unknown';
  accessibility: string[];
  acceptsEvacuees: boolean;
  observedAt: string;
  sourceLabel: string;
};
```

Capacity must be time-dependent. A location without current operating status
must not be presented as an available emergency destination.

## 5. Mathematical implementation

### Phase A: hazard normalization and provenance

Create `hazard-normalization.ts` with:

- unit validation and conversion;
- timestamp-window alignment;
- min–max and robust percentile normalization;
- missing-data masks;
- confidence propagation;
- stale-data detection; and
- a `LayerQualitySummary` returned with every calculation.

For each normalized field, preserve:

```text
normalized value
raw value
source timestamp
validity window
confidence
missing/stale flag
```

Do not replace missing smoke or wind with zero. Use `unknown` masks and lower
the scenario capability status.

### Phase B: multimodal network

Replace the current centroid-proxy graph only when a valid road/pedestrian
network is available. Retain the tract graph as a screening fallback.

Nodes represent intersections, sidewalk junctions, tract connectors, and refuge
sites. Edges represent movement links. Add explicit transfer edges between
tracts and the nearest network nodes.

For each edge `e`, compute a planning traversal cost:

```text
baseTime(e) = length(e) / effectiveSpeed(e)

effectiveSpeed(e) = baselineSpeed(e)
                    × trafficFactor(e)
                    × accessibilityFactor(e)

hazardPenalty(e) =
    smokeWeight    × normalizedSmoke(e)
  + windWeight     × windExposure(e)
  + fireWeight     × perimeterExposure(e)
  + fuelWeight     × fuelSusceptibility(e)

scenarioCost(e) = baseTime(e) × (1 + hazardPenalty(e))
```

Hard closures should remove an edge. Soft hazards should increase cost and
uncertainty rather than automatically remove the edge.

Wind exposure should be directional. A first proxy can use the cosine between
the edge bearing and wind travel direction; a later version can use a plume
model. Do not describe the first proxy as a smoke-dispersion simulation.

### Phase C: smoke and fire exposure

Implement two independent mechanisms:

1. **Overlay exposure:** sample smoke concentration, heat, and perimeter
   proximity at nodes and edges.
2. **Scenario propagation:** move a smoke/fire influence field according to
   wind and declared spread assumptions.

The second mechanism must be clearly marked as modeled or scenario-derived.
Store the parameter set, time step, seed, and source layers.

### Phase D: bottlenecks and access

Run the existing spectral analysis on the declared graph:

- normalized Laplacian;
- algebraic connectivity `lambda2`;
- Fiedler ordering;
- conductance sweep;
- bottleneck edge and region extraction.

For actual movement, use weighted shortest paths to refuge sites. Report:

- nearest reachable site;
- travel time;
- cumulative hazard exposure;
- route confidence;
- site capacity remaining; and
- whether the destination is open and accepting people.

The current cooling-access score should be renamed or extended so users can
distinguish `coolingAccess`, `refugeAccess`, and `evacuationAccess`.

### Phase E: capacity-constrained assignment

For each origin zone, estimate demand from population and a scenario-defined
participation rate. Assign origins to refuge sites subject to capacity:

```text
minimize Σ(origin, site) assignment(origin, site) × routeCost(origin, site)
subject to:
  assigned(origin) ≤ originDemand(origin)
  Σ assigned(origin, site) ≤ siteAvailableCapacity(site)
  assignment(origin, site) = 0 when route is closed or site is unavailable
```

The first implementation can use greedy nearest-feasible assignment. A later
version can use min-cost flow when the network and capacity data are stable.
Always report unmet demand instead of hiding it.

### Phase F: disruption and uncertainty

Extend the existing percolation engine to sample:

- edge closure probability;
- traffic degradation;
- smoke penalty uncertainty;
- perimeter growth scenarios;
- shelter availability; and
- capacity reduction.

For each scenario, report reachable population, unmet demand, median route time,
and confidence intervals. Use deterministic seeds for reproducible demos and
record the seed in the result.

## 6. Product integration

### 6.1 Simulator

Add a scenario mode selector:

- Heat baseline
- Heat + smoke
- Heat + active perimeter
- Heat + smoke + mobility disruption
- Full multihazard planning scenario

Add controls for scenario date/time, smoke weight, wind confidence, closure
assumptions, shelter participation rate, and capacity reduction. Defaults must
be conservative and clearly labeled.

Add result cards for:

- population reachable to open refuge;
- unmet refuge demand;
- median and 95th-percentile route time;
- smoke exposure along selected routes;
- bottleneck roads/tracts;
- available capacity by site; and
- reliability interval under disruption.

### 6.2 Map

Add independently toggleable layers:

- wind arrows;
- smoke concentration;
- fuel susceptibility;
- active/scenario fire perimeter;
- road closures and traffic speed;
- evacuation/refuge routes;
- shelter capacity; and
- bottleneck regions.

Every layer legend should show source time, truth status, confidence, and a
plain-language limitation.

### 6.3 Reports

Export a scenario report containing:

- input layer manifest and hashes;
- parameter values;
- method version;
- random seed;
- graph summary;
- top bottlenecks;
- reachable and unmet population;
- shelter assignment table;
- uncertainty interval;
- attribution; and
- safety interpretation.

## 7. Delivery phases

### Phase 0 — contracts and governance

Deliver:

- Zod schemas for all contracts;
- provenance and truth-status types;
- stale/missing-data policy;
- safety copy and capability-status vocabulary;
- attribution and license checks;
- deterministic fixtures for wind, smoke, fuel, roads, perimeters, traffic,
  and shelters.

Exit criteria:

- invalid units, timestamps, coordinates, capacities, and geometries are
  rejected;
- every fixture identifies itself as synthetic;
- no unavailable input is silently treated as zero risk.

### Phase 1 — real mobility and refuge graph

Deliver:

- road/sidewalk graph adapter;
- tract-to-network connectors;
- refuge-site nodes;
- shortest-path travel time;
- shelter operating status and capacity;
- capacity-constrained greedy assignment.

Exit criteria:

- closed roads are not routed;
- closed or full shelters are not assigned new demand;
- unmet demand is visible and tested;
- route results are deterministic for a fixed fixture.

### Phase 2 — smoke, wind, and perimeter overlays

Deliver:

- wind vector normalization;
- smoke overlay sampling;
- perimeter intersection and distance penalties;
- directional edge penalties;
- map legends and provenance panels.

Exit criteria:

- changing wind direction changes directional exposure;
- perimeter intersections close or penalize the intended links;
- smoke values retain units and timestamps;
- stale layers visibly lower capability status.

### Phase 3 — fuel and scenario propagation

Deliver:

- fuel susceptibility layer;
- declared spread assumptions;
- time-stepped scenario propagation;
- scenario comparison UI;
- explicit modeled-versus-observed labels.

Exit criteria:

- spread scenarios are reproducible;
- changing fuel continuity changes susceptibility, not certainty of ignition;
- modeled outputs cannot be rendered as observed layers;
- parameter and seed manifests export correctly.

### Phase 4 — reliability and capacity stress testing

Deliver:

- multihazard percolation;
- traffic degradation scenarios;
- shelter capacity reduction;
- Monte Carlo intervals;
- bottleneck ranking under scenario ensembles.

Exit criteria:

- reliability intervals widen when uncertainty increases;
- results distinguish edge reachability from people served;
- capacity failure produces unmet-demand output;
- seeded runs reproduce exactly.

### Phase 5 — validation and public release gate

Deliver:

- comparison against historical or partner-provided observations;
- sensitivity and ablation reports;
- emergency-management and community review;
- accessibility and plain-language interpretation review;
- production data freshness monitoring.

Release gate:

- no public emergency claim without an accountable data owner;
- no route recommendation without current closure and shelter-status policy;
- no public smoke-health interpretation without a qualified source and current
  health guidance;
- every published layer has provenance, limitations, and a rollback path.

## 8. Testing strategy

### Unit tests

- unit and direction conversions;
- robust normalization and missing masks;
- wind-bearing calculations;
- perimeter intersection and distance;
- smoke and hazard penalty monotonicity;
- shortest paths around closures;
- capacity assignment and unmet demand;
- Laplacian, conductance, access, and percolation invariants;
- deterministic seed reproduction.

### Property tests

- adding capacity cannot increase unmet demand;
- closing an edge cannot improve the same route's safety without another
  declared change;
- increasing smoke penalty cannot decrease route cost;
- increasing traffic speed cannot increase base travel time;
- removing all sinks returns zero reachable refuge population;
- disconnected graphs report zero or insufficient connectivity appropriately.

### Scenario tests

Create small fixtures for:

1. one hot neighborhood with one open shelter;
2. two neighborhoods separated by a single bridge road;
3. a perimeter that closes the bridge;
4. wind that increases smoke on one side of the city;
5. a full shelter forcing reassignment and unmet demand;
6. stale smoke and traffic data;
7. missing wind or missing capacity;
8. multiple simultaneous edge failures.

### UI and accessibility tests

- all hazard layers can be toggled independently;
- map legends identify uncertainty and truth status;
- keyboard users can inspect a bottleneck and route;
- color is not the only encoding of smoke, fire, or capacity;
- reduced-motion mode disables animated hazard effects;
- safety disclaimers remain visible at the point of interpretation.

## 9. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Users interpret proxies as predictions | Truth-status labels, method panel, and prominent limitations |
| Stale closures or shelter status | Validity windows, freshness badges, and capability downgrade |
| False precision from composite scores | Show component layers, not only a single priority score |
| Incomplete road or sidewalk coverage | Coverage diagnostics and explicit “network incomplete” state |
| Capacity data is unavailable | Report unknown capacity; do not assume unlimited access |
| Monte Carlo results look authoritative | Show trial count, seed, interval, and model interpretation |
| Sensitive location or vulnerable-population exposure | Minimize personal data and aggregate public outputs |
| Copied upstream code loses attribution | Preserve MIT notice and maintain the attribution file |

## 10. Definition of done

The multihazard release is ready for a public planning beta when:

- all seven data families have validated contracts;
- the system can run a deterministic synthetic scenario offline;
- roads, closures, smoke, wind, perimeter, fuel, traffic, and shelter capacity
  affect the result through documented mechanisms;
- route and capacity results are distinguishable from tract screening results;
- uncertainty and data freshness are visible;
- reports contain complete provenance and attribution;
- unit, property, scenario, UI, and accessibility tests pass;
- partner review confirms that the language cannot reasonably be mistaken for
  an emergency command or operational fire forecast.

## 11. Immediate next actions

1. Add `src/shared/schemas/multihazard.ts` and the provenance contracts.
2. Add deterministic synthetic road, smoke, wind, perimeter, fuel, traffic,
   and shelter fixtures.
3. Implement `road-network.ts` and replace centroid routing for fixtures.
4. Implement shelter capacity assignment and unmet-demand reporting.
5. Add smoke, wind, and perimeter penalties to route costs.
6. Extend percolation to sample closures, traffic, smoke, and capacity.
7. Add the multihazard simulator controls and map layers.
8. Add report export, provenance display, and the release-gate tests.
