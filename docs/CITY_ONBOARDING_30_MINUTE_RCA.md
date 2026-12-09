# City onboarding speed: root-cause analysis and 30-minute contract

Date: **2026-12-08**

## Outcome

A user-supplied city can be activated as a usable, city-scoped boundary
workspace in less than 30 minutes when these three inputs are available:

1. canonical city identity;
2. explicit legal or administrative study scope; and
3. structurally valid boundary GeoJSON.

Thermal acquisition, independent-sensor comparison, spectral processing, and
accountable scientific review continue asynchronously. They must not make the
city selector, boundary map, provenance workspace, or onboarding status appear
unavailable.

This is an activation SLO, not a promise that external data providers and human
reviewers will produce a full scientific release in 30 minutes.

## Root causes

### 1. “Onboarded” had two incompatible meanings

The product treated “city workspace exists” and “full scientific study is
released” as one completion state. A user therefore saw every scientific gate
as onboarding delay even after a useful city boundary workspace was available.

**Correction:** activation and scientific release are separate state machines.
The API now returns `activationSla` alongside release readiness.

### 2. Bengaluru was used to build the platform, not only configure a city

The Bengaluru effort introduced reusable jurisdiction, source capture,
boundary repair, promotion, thermal inventory, processing, replication,
independent-sensor, review-packet, and scoped-release contracts. Twenty
implementation passes represent platform development that future cities reuse;
they are not the expected per-city workflow.

**Correction:** new-city work uses existing contracts and configuration. A city
must not require route, renderer, API, or validator branches.

### 3. External acquisition sat on the synchronous critical path

Provider discovery, Earthdata authorization, downloads, retries, and processing
were treated as prerequisites to a useful experience. Their duration depends on
third-party availability, asset size, and credentials.

**Correction:** source acquisition is a resumable background lane. Boundary
activation never waits for NASA, cloud storage, raster processing, or graph
analysis.

### 4. Accountable review was presented like system processing

Jurisdiction, reuse, geometry, thermal interpretation, local climate, and
release-scope decisions require accountable people. Waiting for those decisions
is governance latency, not application latency.

**Correction:** review gates show `review_required`, name the requested decision,
and leave the workspace usable. A spinner is reserved for active computation;
it must never represent waiting for a person.

### 5. Full regression suites were repeatedly run after narrow slices

The complete Python suite currently takes roughly four minutes. Running it after
each small evidence step multiplied engineering elapsed time without improving
the user’s activation path.

**Correction:** use focused contract tests during a slice, one complete suite at
the release boundary, and `make validate-city-fast-path` for the activation SLO.

### 6. Progress emphasized gate count instead of usable milestones

All gates were visually weighted equally. Users could not tell that the city
workspace and map were ready while advanced evidence was still being reviewed.

**Correction:** the UI now leads with four milestones: workspace, scope and
boundary, thermal evidence, and full-study release. Detailed gates remain
available as audit evidence.

## 30-minute budget

| Activity | Target | Blocking? | Failure behavior |
| --- | ---: | --- | --- |
| Select or create canonical city workspace | 2 min | Yes | Stay on identity step with field-level guidance |
| Select legal study scope | 3 min | Yes when configured | Preserve choices; explain why scopes are not interchangeable |
| Upload and structurally validate boundary | 10 min | Yes | Reject safely without losing workspace identity |
| Save boundary and refresh city-scoped map | 5 min | Yes | Retry the affected transaction only |
| Show provenance checklist and background evidence status | 5 min | No | Workspace remains usable |
| Contingency | 5 min | — | Total activation budget remains 30 min |

The automated operations should normally consume seconds; the budget includes
human selection and file handling.

## Runtime contract

`activationSla.achieved` is true only when identity, required jurisdiction, and
boundary are ready. It does not depend on thermal, spectral, scenario, or review
completion.

The contract exposes:

- `targetMinutes: 30`;
- `scope: interactive_city_workspace`;
- milestone state and per-milestone target;
- explicitly excluded external and review work; and
- the independent release stage and readiness state.

Python, Node, and browser consumers use the same milestone semantics.

## Operator command

```bash
make validate-city-fast-path ONBOARD_CITY=<city-id>
```

Exit code `0` means the interactive city workspace meets the activation
contract. Exit code `2` means identity, jurisdiction, or boundary input is still
needed. The command does not run downloads, graph processing, or the full test
suite.

## Background lane

After activation, jobs may independently advance:

1. immutable source acquisition;
2. thermal QA and processing;
3. temporal and independent-sensor comparisons;
4. component-scoped spectral candidates;
5. review packets and accountable decisions; and
6. explicit release promotion.

Every job is resumable, city-scoped, checksum-bound, and non-promoting by
default. A failure updates only its own evidence stage and must not blank the
city workspace.

## Success measures

- 95th percentile identity-to-boundary-workspace time below 30 minutes;
- no network-provider request on the synchronous activation path;
- no scientific review represented by an indeterminate spinner;
- no cross-city fallback;
- refresh or retry affects only the failed stage;
- full release remains impossible without its evidence and review contracts.

