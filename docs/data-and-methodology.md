# Data, methodology, and honest interpretation

## What this app is trying to accomplish

Urban Heat Commons is a decision-support prototype for exploring how heat exposure, environmental conditions, and social conditions may overlap across neighborhoods.

Its purpose is to help people ask better questions:

- Where should a city collect more measurements?
- Which neighborhoods deserve closer field investigation?
- Where might shade, cool roofs, reflective pavement, or cooling centers be worth evaluating?
- How could residents, sensors, satellite observations, and public datasets be brought into the same conversation?

It is not an emergency-response system, a medical tool, a public-health diagnosis, a legal determination, or a replacement for official weather, fire, evacuation, or cooling guidance.

The app does not prove that a person or neighborhood is safe or unsafe. It helps compare places and prioritize follow-up work.

## The map has several different kinds of evidence

The visual layers are intentionally separate because they answer different questions.

### 1. Official city boundaries and Census tracts

The city boundary files come from the U.S. Census Bureau TIGERweb Incorporated Places layer. The tract geometries come from the Census TIGERweb Census Tracts layer. They define the geographic units used by the map; they do not measure heat or vulnerability.

### 2. ACS social vulnerability screening

The blue-to-purple tract fill is a relative screening score derived from Census American Community Survey indicators in the 2024 Planning Database. The indicators currently include population, median income, older adults, disability, unemployment, public assistance, internet access, and renter share.

The score is a screening aid, not a Census designation and not a prediction about an individual. A higher score means that more socioeconomic factors associated with difficulty coping with heat are present relative to other tracts in the selected city. It does not mean that the tract has hotter air or hotter ground.

The score should be read as:

> “This place may deserve more attention when combined with heat and infrastructure evidence.”

It should not be read as:

> “Everyone here is vulnerable,” “this community is deficient,” or “this tract will experience a specific health outcome.”

ACS estimates describe populations and time periods. They are not live conditions and do not identify individual residents.

### 3. Landsat thermal evidence

The Landsat layer contains tract-level means calculated from Landsat Collection 2 Level-2 `ST_B10` surface-temperature scenes. The extraction applies the published scale and offset, converts Kelvin to Celsius, rejects invalid values, and masks Landsat `QA_PIXEL` fill, cloud, cirrus, cloud-shadow, and snow bits.

Adjacent scenes are combined when a single path/row does not cover the full city boundary. The scene IDs, acquisition timestamps, cloud cover, projections, quality mask, and coverage counts are stored in `public/data/thermal/`.

This is land-surface temperature, not air temperature. It varies with surface material, vegetation, moisture, time of day, season, and satellite viewing conditions. It should not be presented as a personal heat exposure measurement or as a direct health-risk estimate.

Some tracts can be blank when all available pixels were rejected by the quality mask. Blank means “no valid observation in this evidence set,” not “cool.”

### 4. Planning proxy: heat and vulnerability

The layer labeled **Planning Proxy: Heat & Vulnerability** is a derived model used to support exploration and intervention scenarios. It is not the same thing as the official Landsat layer or the ACS screening layer.

The current prototype score combines seeded neighborhood inputs using this structure:

| Component | Approximate contribution |
| --- | ---: |
| Thermal anomaly | 32% |
| Tree-canopy deficit | 22% |
| Impervious surface | 16% |
| Income vulnerability | 18% |
| Health vulnerability proxy | 12% |
| Cooling-center relief | subtractive adjustment, capped |

The thermal input, canopy, imperviousness, income, health, and cooling-center values in this planning model come from the application’s deterministic demonstration/domain dataset unless explicitly replaced by an operational repository. The calculation is transparent and testable, but the current seeded values are not a claim that every underlying value is a live, independently verified observation.

The proxy is useful because it combines multiple signals into a prioritization surface. It can help compare intervention scenarios, rank areas for follow-up, and show how a decision model behaves. It is not useful as proof of current danger, causation, or expected health outcomes.

### 5. Sensors and community reports

Sensors and reports represent observations or records available to the application. Demonstration records are not automatically equivalent to a calibrated monitoring network or a statistically representative survey. Operational use would require sensor calibration, provenance, timestamps, quality control, moderation, and a documented privacy process.

## Why keep the planning proxy?

Satellite and Census evidence answer different questions and have different gaps. Landsat provides spatially consistent surface observations but is intermittent and not a direct measure of air temperature. ACS provides population-level context but is not a live heat observation. A planning proxy makes those distinctions explicit while allowing the user to test “what if?” interventions.

The value-add is therefore synthesis and comparison, not false precision:

1. Observe a spatial pattern.
2. Ask which social and environmental conditions overlap with it.
3. Select a possible intervention.
4. Compare a modeled scenario.
5. Validate the result with local measurements, community expertise, and public agencies before acting.

## What the simulator means

Simulator outputs are directional estimates from explicit assumptions. They are not guaranteed savings, guaranteed cooling, or guaranteed residents protected. They should be used to compare scenarios, not to approve construction, allocate emergency resources, or make individual decisions without local validation.

## ECOSTRESS status

ECOSTRESS Collection 2 Version 2 tiled L2 LSTE data is now included as an independent thermal comparison layer. The current ECOSTRESS observations are from June 2025, while the current Landsat scenes are from September–October 2025, so they are not same-day validation. The app keeps them separate because the sensors observe at different times and have different retrieval characteristics. It is not used to overwrite Landsat values or to manufacture a combined “truth” value.

The current aggregates use authenticated NASA LP DAAC files, the `LST_err` uncertainty layer, the cloud and water masks, mandatory/data-quality QC bits, a 2.5 K maximum retrieval-error threshold, and official Census tract geometries. Coverage and scene metadata are recorded in `public/data/ecostress/*.json`.

## Cross-sensor comparison

The map’s **Cross-sensor comparison** layer computes:

```text
ECOSTRESS surface temperature − Landsat surface temperature
```

for tracts where both sensors have quality-cleared observations. It is deliberately shown as a comparison layer rather than a single blended temperature.

The current map categories are:

- teal: absolute difference ≤ 2°C, spatially consistent at this screening threshold;
- amber: difference greater than 2°C and up to 5°C, seasonally different;
- red: difference greater than 5°C, strongly different;
- blank: one or both sensors lack a valid observation.

These colors do not mean that ECOSTRESS or Landsat is correct and the other is wrong. The current ECOSTRESS observations are from June 2025 and the Landsat scenes are from September–October 2025. A large difference can therefore be caused by season, weather, time of day, surface moisture, vegetation, land-cover change, spatial aggregation, or retrieval uncertainty. The comparison is useful for finding stable spatial patterns, identifying tracts that need investigation, and making data disagreement visible. It is not same-day sensor validation, a bias estimate, or proof of a causal heat change.

For true cross-sensor validation, the project should acquire temporally matched observations, apply harmonized spatial support and quality rules, report uncertainty intervals, and evaluate agreement with statistics such as bias, mean absolute error, RMSE, robust median absolute deviation, and spatially blocked confidence intervals.

## Appropriate use

Appropriate uses include:

- education and public explanation;
- comparing neighborhoods for further study;
- designing field campaigns and sensor placement;
- generating hypotheses about cooling interventions;
- communicating uncertainty and data gaps;
- supporting community and agency discussion.

Inappropriate uses include:

- emergency dispatch or evacuation decisions;
- individual medical, insurance, employment, housing, or eligibility decisions;
- labeling communities as inherently vulnerable;
- claiming that modeled values are live observations;
- presenting a map color as proof of causation;
- deploying an intervention without local engineering, public-health, community, and regulatory review.

## Accountability commitments

The project should preserve these rules as it evolves:

1. Label measured, estimated, modeled, and demonstration values separately.
2. Preserve source URLs, dataset vintages, scene IDs, acquisition dates, transformations, and quality filters.
3. Show missingness instead of silently imputing observations.
4. Avoid individual inference from population statistics.
5. Make formulas and weights inspectable.
6. Treat community knowledge as evidence that complements—not merely decorates—remote sensing and administrative data.
7. Prefer an honest limitation to a visually impressive unsupported claim.

## Primary sources

- [U.S. Census Bureau TIGERweb](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/28) — incorporated-place boundaries.
- [U.S. Census Bureau TIGERweb Census Tracts](https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/tigerWMS_Current/MapServer/8) — tract geometries.
- [U.S. Census Bureau 2024 Planning Database](https://www2.census.gov/adrm/PDB/2024/) — tract-level ACS planning indicators.
- [Microsoft Planetary Computer Landsat STAC documentation](https://planetarycomputer.microsoft.com/docs/quickstarts/reading-stac-r/) — public Landsat catalog access.
- [USGS/NASA Landsat Collection 2 Level-2 documentation](https://www.usgs.gov/media/files/landsat-8-9-collection-2-level-2-science-product-guide) — surface-temperature product interpretation.
- [NASA LP DAAC ECOSTRESS Earthdata guide](https://lpdaac.usgs.gov/documents/227/ECO_Earthdata_Search_Quick_Guide.pdf) — official ECOSTRESS access workflow.
