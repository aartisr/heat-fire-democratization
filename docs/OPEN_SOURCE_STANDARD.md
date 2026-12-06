# Open-source quality and assurance standard

This document defines the controls this repository can actually demonstrate.
It is a living checklist, not a certification and not evidence that any modeled
intervention will produce a measured public-health outcome.

## Enforced controls

| Area | Repository control | Evidence |
| --- | --- | --- |
| License and reuse | MIT license, citation record, contribution policy | `LICENSE`, `CITATION.cff`, `CONTRIBUTING.md` |
| Governance | Named decision owner, correction process, succession rule | `GOVERNANCE.md`, `.github/CODEOWNERS` |
| Conduct and support | Public behavior and support expectations | `.github/CODE_OF_CONDUCT.md`, `.github/SUPPORT.md` |
| Vulnerability reporting | Private reporting path and supported-version policy | `.github/SECURITY.md` |
| Reproducibility | Pinned runtime dependencies, lockfiles, deterministic fixtures, provenance tests | `requirements.txt`, lockfiles, `tests/test_reproducibility.py` |
| Scientific honesty | Observed, derived, modeled, and illustrative outputs remain distinguishable | `docs/IMPACT_EVIDENCE_PROTOCOL.md`, architecture and city-contract tests |
| City consistency | Shared catalog, package, onboarding, provenance, and map contracts | `scripts/validate_city_*.py`, `tests/test_city_agnostic_contract.py` |
| Accessibility | Semantic navigation, keyboard/touch contracts, contrast checks, responsive browser matrix | web tests and `npm run check:contrast` |
| Performance | Route splitting, bounded payloads, CSS/asset budgets, scenario performance tests | `npm run check:performance`, `tests/test_scenario_performance_contract.py` |
| Supply chain | Dependabot, dependency review, immutable action pins, OpenSSF Scorecard | `.github/dependabot.yml`, workflow checks |
| Static security analysis | CodeQL for Python and JavaScript/TypeScript | `.github/workflows/codeql.yml` |
| Release integrity | Explicit release checklist; no invented DOI or validation status | `docs/RELEASE_PROCESS.md` |

## Local verification levels

`make quality-fast` is the contributor feedback loop. It checks repository and
workflow hygiene, documentation links, TypeScript, frontend units, and contrast
without running the data-heavy scientific matrix.

`make quality` is the release gate. It runs Python, frontend, and Node contract
tests; city validators; deployment-asset checks; workflow pinning; TypeScript;
contrast; lockfile and performance budgets; documentation links; and the
production build. Browser tests and hosted security analysis run in GitHub CI.

Passing checks means the declared contracts held for that revision. It does not
mean the software is defect-free, independently validated, suitable for an
emergency decision, or universally applicable.

## Maintainer-only or hosted controls

The following require GitHub repository settings and must be verified there:

- branch protection and required status checks;
- private vulnerability reporting and secret scanning;
- review enforcement and administrator bypass policy;
- deployment-environment protection and least-privilege credentials;
- retention of CodeQL and Scorecard findings.

## Known structural debt

The Git history contains large scientific data objects. Current hygiene checks
prevent generated environments and oversized new blobs, but reducing historical
clone size requires a coordinated history migration. Such a rewrite changes
commit identifiers and must not be performed without maintainer approval,
backup, contributor notice, and a migration plan. Future large, immutable data
releases should use a scientific data archive, release assets, or another
content-addressed store with checksums and durable citations.

## External frameworks

The project uses the OpenSSF Best Practices and Scorecard programs and FAIR
research-software principles as improvement frameworks. A workflow result or
self-assessment is a signal, not third-party certification. Badges should be
displayed only after the corresponding public record exists.
