# Heat–Fire Multihazard UI Plan

## Executive recommendation

Do not add a separate dashboard full of hazard tiles. Add one prominent
**Resilience Lens** to the existing Explorer and connect it to a deeper
**Scenario Lab** in the Simulator.

The highest-value user question is:

> **Which heat-stressed neighborhoods have the least reliable access to open
> refuge when smoke, fire, and road disruptions are considered?**

That question combines the project’s existing strengths—heat inequity,
community evidence, cooling interventions, and graph resilience—with the new
multihazard inputs. It produces an actionable planning insight without
pretending to be an emergency command system.

## Research review: ten strong reference products

The plan draws on patterns from ten authoritative or technically influential
websites. The goal is to learn interaction patterns, not copy branding or imply
that this project is an official emergency service.

| Reference | Useful pattern | Lesson for heat-fire-democratization |
| --- | --- | --- |
| [AirNow Fire and Smoke Map](https://fire.airnow.gov/) | Separate toggles for air quality, smoke, fires, perimeters, detections, and wind; geolocation; basemap choices | Keep hazard layers independent and offer a clear “near me”/active-city context |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/map/) | Active-fire detections with explicit limitations about satellite resolution, clouds, and false interpretation | Show detection confidence, pixel scale, timestamp, and a warning that a detection is not the full fire perimeter |
| [NOAA Fire Weather Tools](https://www.noaa.gov/noaa-wildfire/fire-weather-tools) | Separates forecast products, on-site incident weather, satellite products, and public-safety information | Separate observed, forecast, and modeled layers instead of blending them into one risk color |
| [NOAA Hazard Mapping System](https://ospo.noaa.gov/products/land/hms.html) | Near-real-time fire and smoke products with known limitations from clouds, terrain, canopy, and sensor resolution | Put data-quality caveats beside the layer, not buried in documentation |
| [FEMA National Risk Index](https://hazards.fema.gov/nri/map) | Combines hazard, social vulnerability, and community resilience at county and tract scales | Preserve the distinction between hazard, vulnerability, and resilience; allow layer-by-layer inspection |
| [FEMA Common Operating Picture](https://content.govdelivery.com/attachments/USDHSFEMA/2026/05/29/file_attachments/3667136/FEMA%20Daily%20Ops%20Briefing%2005-29-2026.pdf) | Central map plus concise operational counts such as affected population, open shelters, warnings, and closed roads | Use a small “situation strip” above the map, but only with current, attributable data |
| [NIFC Maps](https://www.nifc.gov/fire-information/maps) | Separate current-fire, historical-fire, downloadable-data, weather, and outlook pathways | Provide “Now,” “History,” and “Scenario” modes rather than mixing all temporal states |
| [CAL FIRE](https://www.fire.ca.gov/) | Incident list, perimeter, evacuation orders/warnings, wind, smoke/haze, red-flag warnings, containment, and frequent-update language | Make incident status and evacuation status distinct, with a source timestamp and official-link escape hatch |
| [WIFIRE Firemap](https://firemap.sdsc.edu/) | Decision-support framing, satellite update cadence, official perimeter cadence, and research/agency downloads | Show update cadence and make the map useful for comparison and planning, not only live monitoring |
| [Esri Emergency Management Operations](https://solutions.arcgis.com/emergency-management/response/situational-awareness/) | Common operating picture with map plus compact indicators for incidents, affected people, shelters, warnings, roads, and occupancy | Pair the map with a small set of decision metrics and a contextual side panel |

AirNow explicitly separates smoke plumes from ground-level air quality, and
notes that satellite plumes may not represent surface conditions. NASA FIRMS
also warns that a satellite thermal anomaly is not necessarily an entire fire.
Those distinctions should directly shape our UI semantics. [AirNow](https://fire.airnow.gov/), [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/map/)

## Proposed information architecture

### Existing Explorer: add the Resilience Lens

The Explorer is the best home because it already contains the map, tract
selection, layer controls, sensors, reports, wildfire scenarios, and tract
inspection.

Add a segmented mode switch above the map:

```text
Evidence     Resilience     Community
```

The existing Evidence mode remains the default. Resilience is a deliberate
user choice and does not silently change the meaning of the current heat map.

### Existing Simulator: add the Scenario Lab

The Simulator should answer “what changes if conditions or investments change?”
It should contain the controls and comparisons; the Explorer should contain the
spatial explanation.

Add a second simulator subsection:

```text
Cooling interventions     Multihazard scenario
```

The multihazard scenario compares baseline and disruption cases, for example:

- current conditions;
- high smoke, normal roads;
- high smoke plus selected road closures;
- perimeter expansion scenario;
- reduced shelter capacity;
- combined stress test.

## Explorer Resilience Lens layout

```text
┌──────────────────────────────────────────────────────────────┐
│ City · date/time · data freshness · official guidance link   │
├──────────────────────────────────────────────────────────────┤
│ Heat stress │ Smoke exposure │ Open refuge │ Road status     │
├───────────────┬───────────────────────────────┬──────────────┤
│ Layer stack   │                               │ Resilience   │
│               │          MAP                 │ brief        │
│ • Heat        │  heat + smoke + perimeter    │ neighborhood │
│ • Smoke       │  routes + bottlenecks        │ metrics      │
│ • Wind        │                               │              │
│ • Fire        │                               │              │
│ • Mobility    │                               │              │
│ • Refuge      │                               │              │
├───────────────┴───────────────────────────────┴──────────────┤
│ Scenario timeline / baseline · current · planning scenario   │
└──────────────────────────────────────────────────────────────┘
```

### Top situation strip

Use no more than four cards:

1. **Heat stress** — share of residents in high/critical heat tracts.
2. **Smoke exposure** — affected area or residents, with PM2.5/AQI source and
   timestamp where available.
3. **Open refuge** — open sites and available capacity, not just site count.
4. **Network disruption** — closed or penalized roads and the change in
   reachable population.

Every card needs a freshness dot and a small truth-status label:

```text
Observed · Forecast · Derived · Planning proxy · Unavailable
```

If shelter capacity is unavailable, show “Capacity unknown,” not “0.” If smoke
is a satellite plume rather than a surface monitor, say so directly.

### Layer stack

Order layers by user decision, not by data source:

1. Heat and social vulnerability
2. Smoke / air-quality evidence
3. Wind direction and speed
4. Active fire detections
5. Fire perimeters and official evacuation status
6. Roads, closures, and traffic
7. Open refuge sites and capacity
8. Derived bottlenecks and resilience priority

Each layer row should expose a one-sentence explanation, source, timestamp,
confidence, and limitation. Avoid one opaque “multihazard risk” layer as the
default.

### Map symbology

- Heat: existing continuous thermal ramp.
- Smoke: translucent gray-purple overlay with a PM2.5/AQI legend when valid.
- Wind: sparse animated arrows; disable animation under reduced-motion.
- Fire detections: points with confidence and detection-time metadata.
- Perimeters: solid outline for observed/current; dashed outline for scenario.
- Evacuation orders/warnings: distinct patterns and labels, never only color.
- Roads: gray baseline, orange penalty, red closure, blue selected route.
- Refuge: circle size for available capacity and outline for operating status.
- Bottlenecks: amber halo; selected bottleneck becomes a focused explanation,
  not a directive.

## Resilience brief side panel

When a user selects a tract or map region, show a compact narrative panel:

```text
South Phoenix · Resilience brief

Why it is prioritized
High heat + weak modeled access to open refuge

Exposure
Heat: Critical       Smoke: Moderate / modeled
Nearest open refuge: 12 min       Capacity: 64 remaining

Network
1 critical bottleneck · 2 alternate routes
Reachable population under scenario: 78%
95% reliability range: 71–84%

What this means
This is a planning proxy. It does not issue evacuation guidance.

[Inspect evidence] [Compare scenario] [Open official guidance]
```

The “Why it is prioritized” sentence is the product’s central value. It should
be generated from component signals and remain understandable without knowing
graph theory.

## Scenario Lab design

The Scenario Lab should use a two-column comparison:

```text
Baseline                         Stress test
Heat only                        Heat + smoke + closures
Open refuge: 8                    Open refuge: 6
Reachable: 92%                    Reachable: 67%
Unmet demand: 0                   Unmet demand: 4,820
Reliability: 0.86                 Reliability: 0.61
```

Controls should be grouped into three sections:

### Hazard assumptions

- smoke intensity or selected smoke layer;
- wind direction/speed or selected forecast time;
- fire perimeter: observed versus scenario;
- fuel susceptibility scenario.

### Mobility assumptions

- named road closures;
- traffic multiplier;
- walking/transit availability;
- accessibility constraint.

### Refuge assumptions

- open/closed sites;
- available capacity;
- participation rate;
- additional cooling centers or shelters.

The output should prioritize three questions:

1. Who cannot reach refuge?
2. Which road, bridge, or neighborhood connector causes the largest loss of
   reachability?
3. Which intervention improves reachability or capacity most fairly?

## Best value add

The strongest differentiator is not “we show more layers.” Existing products
already do that well. The value add is the connection between:

```text
heat inequity
  + smoke and fire exposure
  + real mobility constraints
  + refuge capacity
  + network robustness
  = transparent equity-weighted resilience gap
```

This enables planning questions that a fire map, AQI map, or heat map alone
cannot answer:

- Which hot neighborhoods lose refuge access first if one bridge closes?
- Which open cooling centers are reachable by the highest-vulnerability
  population?
- Where would an additional cooling center reduce unmet demand most?
- Which route appears short but becomes high-exposure under smoke and wind?
- Which “safe” area is only safe because capacity data is missing?

The primary call-to-action should therefore be **“Find the resilience gap,”**
not **“Predict the fire.”**

## Safety and trust requirements

Use the language conventions visible in public fire products:

- “official evacuation order” only when sourced from the responsible agency;
- “observed perimeter” versus “planning perimeter”; 
- “satellite fire detection,” not “fire boundary,” for hotspot data;
- “modeled smoke exposure,” not “air quality,” unless a valid AQ source exists;
- “modeled route,” not “safe route”; and
- “capacity reported at [time],” not “available shelter,” when freshness is
  uncertain.

CAL FIRE distinguishes evacuation orders, warnings, lifted orders, normal
status, perimeters, smoke/haze, wind, and red-flag warnings. That separation is
an excellent model for this product. [CAL FIRE map and legend](https://www.fire.ca.gov/)

The app should always include an **Official guidance** link and state that it
does not replace emergency alerts or incident-command information. Satellite
products should carry their resolution and cloud/terrain limitations, following
the warnings in NASA FIRMS and NOAA products. [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/map/), [NOAA fire weather tools](https://www.noaa.gov/noaa-wildfire/fire-weather-tools)

## Phased UI delivery

### Release 1 — Resilience Lens with synthetic fixtures

- Add Evidence/Resilience/Community mode switch to Explorer.
- Add situation strip with derived metrics and truth-status labels.
- Add layer stack and resilience brief.
- Use the existing heat-fire resilience graph and seeded percolation results.
- Clearly mark all new data as synthetic demonstration data.

### Release 2 — Scenario Lab

- Add baseline/stress-test comparison.
- Add closure and smoke penalty controls.
- Add bottleneck explanation and route comparison.
- Add unmet-demand and capacity outputs.

### Release 3 — Real hazard and mobility feeds

- Add source adapters for smoke, wind, fire perimeters, roads, traffic, and
  refuge capacity.
- Add freshness monitoring and source health states.
- Add official-source links and per-layer provenance panels.

### Release 4 — Validation and civic review

- Test with local emergency-management and public-health partners.
- Review language with community organizations.
- Compare modeled route disruption with historical closures and observed
  accessibility.
- Run accessibility, reduced-motion, mobile, and low-bandwidth QA.

## Success metrics

Measure value with user outcomes, not layer count:

- A first-time user can explain why a neighborhood is prioritized within 30
  seconds.
- A user can distinguish observed, forecast, derived, and planning-proxy data.
- A user can identify the highest-impact bottleneck in one scenario.
- A user can see the difference between reachable population and shelter
  capacity.
- A user can reproduce a scenario from its seed and parameter manifest.
- No reviewer interprets a planning proxy as an evacuation order or official
  route.

## Implementation entry points

The UI should build on the current application rather than introduce a parallel
product:

- Explorer route: `src/pages/ExplorerPage.tsx`
- Simulator route: `src/pages/SimulatorPage.tsx`
- Existing map: `src/widgets/map-viewport/UrbanHeatMap.tsx`
- Existing layer controls: `src/features/layer-control/`
- Existing alerts: `src/features/emergency-alerts/`
- Existing simulation result: `src/core/domain/cooling-simulator.ts`
- Existing resilience math: `src/core/domain/heat-fire-resilience.ts`
- Multihazard plan: [`heat-fire-multihazard-implementation-plan.md`](./heat-fire-multihazard-implementation-plan.md)

## Bottom line

Put the multihazard experience in the **Explorer’s Resilience Lens**, expose
the assumptions in the **Simulator’s Scenario Lab**, and make the central
output a **resilience gap**: high heat and exposure combined with unreliable
access to open refuge.

That is more valuable and more trustworthy than adding a generic composite
hazard score or copying an emergency-operations dashboard.
