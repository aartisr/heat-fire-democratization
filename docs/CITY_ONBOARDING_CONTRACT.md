# City onboarding contract

This is the contract every new city must satisfy before it is presented as a
full study. It is independent of city names, map vendors, or UI routes.
Last reviewed: 2026-12-03.

## One command

```bash
make validate-city-onboarding ONBOARD_CITY=new-york-city
```

The same report is available from
`GET /api/v1/cities/{city_id}/onboarding-contract`.

## Readiness states

| State | Meaning | Product behavior |
| --- | --- | --- |
| `ready` | A complete registered evidence package, spectral triad, Action Readiness contract, and thermal metadata are present and valid. | Full study features may be enabled. |
| `upload_first` | The city is supported by the catalog, but local evidence is not present yet. | Show onboarding instructions and neutral/empty evidence states. |
| `blocked` | A registered package violates the contract or contains invalid files. | Do not enable full study features; fix the reported errors. |

`upload_first` is a successful safety state, not a failed request. It prevents
the application from silently borrowing Boston data for another city.

## Required city profile

The shared `data/city_catalog.json` entry must provide a unique canonical id,
display name, aliases, region, valid geographic bounds where possible, a
default CRS, explicit boundary requirements, and a plain-language description.

## Required evidence package

When a city is promoted beyond `upload_first`, its registered package must
declare and validate:

1. a boundary artifact;
2. a Cheeger/bottleneck artifact;
3. a cooling-access artifact;
4. an Action Readiness contract;
5. provenance and schema-valid files for every declared artifact;
6. city-specific thermal metadata when thermal study features are enabled;
7. a study guide or equivalent evidence note.

The three spatial artifacts form the spectral triad. They must be complete as a
set; a partial triad is never presented as a full spectral study.

## Generic Action Readiness contract

Action Readiness is a separate planning surface. The UI must never substitute a
Cheeger layer for it. Each city declares one of these equivalent forms in
`data/cities/{city_id}/metadata/map_layers.json`:

1. `layers.actionReadiness`: an explicit GeoJSON surface whose features carry a
   numeric `street_intervention_signal`; or
2. `layers.graphCoolingAccess` plus `layers.coolingAccess`: aligned GeoJSON
   surfaces from which the shared runtime derives Action Readiness.

The derived calculation is deterministic and city-neutral:

`signal = clamp(0.6 × normalized temperature need + 0.4 × cooling-access constraint, 0, 100)`

Temperature need is normalized within the city’s registered graph cells. The
cooling-access constraint is `100 - coolingAccessScore`. The result is a
planning prioritization signal—not a direct satellite pixel, a health forecast,
an intervention guarantee, or proof of facility accessibility. Explicit and
derived implementations must expose the same canonical field and tooltip
meaning so a city can change data sources without changing the user workflow.

Boston currently declares an explicit Action Readiness artifact. New York City
declares the aligned graph-cell and cooling-access sources, so the same contract
derives its Action Readiness surface without borrowing Boston data.

## New York City gate

New York City now passes the platform, catalog, boundary, thermal, spectral
triad, package, provenance, and review portions of the contract and is reported
as `ready`. The registered study is component-wise: it does not claim one
citywide Cheeger metric, and its cooling layer is an inferred low-temperature-
sink linkage proxy rather than verified cooling infrastructure or pedestrian
accessibility.

## Regression protection

The contract is covered by `tests/test_city_onboarding_contract.py`, the city
catalog validator, the package validator, Python tests, frontend tests, Node
HTTP contract tests, lint, build, performance, lockfile, contrast, and docs-link
quality gates. Responsive smoke coverage runs at desktop, tablet, and mobile
Chromium viewports; the live browser suite additionally requires the API
service. Boston and New York readiness are asserted independently, and both
must resolve their own artifact paths.
