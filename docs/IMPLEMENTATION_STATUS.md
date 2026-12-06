# Repository Capability Status

Created by [Aarti S Ravikumar](https://ai-aarti.com/) for [Urban Heat Democratization](https://urban-heat.ai-aarti.com/).

Last reviewed: 2026-12-03

This is the concise status record for readers checking what the public
application can support. It is the status source of truth for documentation;
historical plans and archived reports must not override it. Start with the
[documentation guide](README.md), [Boston study guide](BOSTON_STUDY_GUIDE.md),
[NYC remaining work plan](NEW_YORK_CITY_REMAINING_WORK_PLAN.md), and [research
wiki](wiki/README.md).

## Available now

- A web application and API for city evidence, exploratory scenarios, runs, exports, and research methods.
- Registered Boston and New York City study packages with city-specific
  boundaries, thermal evidence, overlays, provenance, and explicit limitations.
  Boston and NYC are not interchangeable: each package is resolved by its
  canonical city id and cannot inherit another city's artifacts.
- Upload-first onboarding for Chicago, Los Angeles, Houston, custom geographies,
  and future cities through the same generic contract.
- Graph, spectral, conductance, reliability, percolation, and raster methods with source code and tests. Their results describe a model built from stated inputs and assumptions.
- A mitigation lab with a bounded browser priority field and a separate teaching-graph analysis. The browser field is not a temperature forecast.
- A responsive city directory and onboarding flow that keeps the selected city
  visible, supports mobile/tablet/desktop layouts, and exposes per-step
  verification rather than hiding readiness behind a dropdown.
- Canonical page metadata, sitemaps, citation information, author attribution, and a static research companion.

## Important limits

- Scenario costs and benefits are exploratory and partly benchmark-derived. The site does not provide validated city-specific engineering, temperature, health, or equity forecasts.
- A graph bottleneck or modeled cooling-access constraint is a prompt for local investigation, not a measured outcome for a person or neighborhood.
- Address-level planning remains a starting checklist. Immediate heat-safety decisions should use current local public-health guidance.
- NYC's registered cooling layer is an inferred low-temperature-sink linkage
  proxy; it is not a cooling-center inventory, walkability measure, or verified
  accessibility result. Component-wise spectral results are not one citywide
  Cheeger ranking.
- The application stylesheet is substantial. CI enforces both a 250 KiB raw ceiling and a 60 KiB compressed-transfer ceiling; further CSS reduction remains worthwhile.

For claims that an intervention changed heat, follow the [impact evidence protocol](IMPACT_EVIDENCE_PROTOCOL.md). For software attribution, use [CITATION.cff](../CITATION.cff).
