# Rigor and validation roadmap

## Standard

The goal is not to make unsupported claims of scientific greatness. The goal is to make every important claim inspectable, reproducible, uncertainty-aware, and testable by independent reviewers.

The application should be considered research-grade only when the following conditions are met.

## 1. Provenance before presentation

Every field used in a map, score, table, or simulation should carry:

- source organization and stable URL;
- dataset and product name;
- version or vintage;
- acquisition or observation time;
- spatial and temporal resolution;
- transformation and calibration steps;
- quality masks and exclusion rules;
- license and redistribution constraints;
- a machine-readable provenance record.

The UI should never make a derived value look like a directly observed value. The evidence ledger is the beginning of this system, not the end.

## 2. Measurement model

Remote sensing, sensors, surveys, and administrative data measure different quantities. The system should define them explicitly:

- Landsat and ECOSTRESS: land-surface temperature, with acquisition-time and retrieval uncertainty;
- sensors: local air or surface observations, with calibration and siting uncertainty;
- ACS: population-level estimates with sampling and non-sampling error;
- reports: observations with selection, recall, moderation, and location uncertainty;
- planning proxy: a derived decision model, not a measurement.

The application should preserve uncertainty intervals or quality classes rather than reducing every source to one visually precise number.

## 3. Spatial and temporal validity

Before combining layers, the pipeline should verify:

- coordinate reference systems and datum;
- geometry validity and boundary vintage;
- raster resolution and resampling method;
- pixel-to-tract aggregation method;
- cloud, shadow, snow, and fill masking;
- time-of-day and seasonal comparability;
- missingness and coverage by tract;
- the modifiable areal unit problem and ecological fallacy risk.

A tract average must not be interpreted as a street-level or household-level condition.

## 4. Statistical methodology

Future analytical layers should prefer methods that quantify uncertainty and spatial dependence, for example:

- hierarchical spatiotemporal models for repeated satellite and sensor observations;
- Gaussian-process or Bayesian spatial models with transparent priors;
- heteroskedastic measurement-error models;
- spatial cross-validation rather than random row splitting;
- multiple-comparison control for hotspot discovery;
- calibration curves and proper scoring rules for probabilistic predictions;
- sensitivity analysis over weights, priors, aggregation scales, and missing-data assumptions.

Advanced mathematics is valuable only when it represents a defensible physical or statistical assumption. Complexity must not be used to disguise weak evidence.

## 5. Causal claims require a causal design

The simulator currently estimates directional scenario changes. It does not identify causal effects. A defensible intervention claim would require:

- a stated causal diagram;
- a defined treatment, outcome, population, and estimand;
- a plausible counterfactual;
- confounder handling;
- pre/post or quasi-experimental design where appropriate;
- external validation against measured outcomes;
- uncertainty around treatment effects;
- explicit assumptions that could be false.

“This tract is hot and has low canopy” is not evidence that planting trees alone will produce a specified temperature reduction.

## 6. Equity and harm safeguards

The system should evaluate:

- whether coverage and missingness differ by neighborhood;
- whether proxies reproduce historical inequities or stigmatize communities;
- whether rankings change under reasonable weight choices;
- whether low-income, elderly, disabled, renter, or disconnected populations are misrepresented;
- whether community members can challenge labels and supply context;
- whether outputs could be misused for enforcement, insurance, displacement, or exclusion.

The preferred output is a transparent prioritization conversation, not an automated label attached to a community.

## 7. Reproducibility and review

Each release should include:

- a locked environment and dependency manifest;
- deterministic build and analysis commands;
- a data snapshot or immutable source references;
- validation reports;
- test fixtures for formulas and edge cases;
- a change log for weights, sources, and thresholds;
- a data dictionary;
- an independent replication path;
- review by domain experts and affected communities.

Results should be reproducible from a clean checkout without relying on hidden local state.

## 8. Acceptance gates before stronger claims

The project should not describe itself as operational or predictive until it has:

1. authenticated, versioned production data pipelines;
2. calibrated sensors and field validation;
3. complete uncertainty propagation;
4. out-of-sample spatial and temporal validation;
5. documented causal assumptions for interventions;
6. subgroup and geographic fairness analysis;
7. independent technical and community review;
8. a governance process for corrections, appeals, privacy, and retirement.

Until then, the accurate description is: **an auditable, evidence-aware urban heat decision-support prototype that generates hypotheses and compares planning scenarios.**

## What “wow” should mean

The strongest version of this app does not ask judges to trust a dramatic map. It lets them click a value, inspect its source, see its quality mask and uncertainty, reproduce its calculation, challenge its assumptions, and understand exactly what would be needed to validate it in the real world.
