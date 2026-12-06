# Governance

Urban Heat Democratization is a maintainer-led public-interest research
software project. Governance is intentionally explicit because map layers,
model outputs, and interface language can affect public interpretation.

## Roles and accountability

- **Maintainer:** Aarti S Ravikumar (`@aartisr`) is currently the sole
  maintainer and final decision owner for code, releases, evidence policy, and
  community moderation.
- **Contributors:** anyone may propose code, documentation, tests, design,
  translations, data adapters, or evidence corrections through an issue or
  pull request. Contribution does not imply endorsement or authorship of a
  scientific claim.
- **Data stewards and community reviewers:** city-specific work should identify
  who can speak for data provenance, local interpretation, privacy, and the
  intended decision context. Software review cannot substitute for that role.

There is no steering committee, paid support commitment, or guaranteed review
time. If the maintainer structure changes, this document and CODEOWNERS must be
updated before authority is delegated.

## How decisions are made

1. Routine fixes and bounded improvements are reviewed against tests,
   maintainability, accessibility, privacy, licensing, and the evidence rules.
2. Changes to a scientific method, public claim, city readiness state, data
   source, or interpretation require a traceable rationale and updated tests or
   documentation.
3. Breaking API, data-contract, or evidence-taxonomy changes require migration
   notes. A versioned release follows `docs/RELEASE_PROCESS.md`.
4. The maintainer may decline changes that overstate evidence, expose sensitive
   information, create an unmaintainable burden, or conflict with the
   public-interest purpose. The reason should be recorded respectfully.

Consensus is preferred, but the maintainer makes the final repository decision
while this remains a single-maintainer project. Material disagreements should
be documented in the issue or pull request rather than resolved privately.

## Corrections and scientific disputes

Evidence corrections are welcome even when no code change is proposed. A
correction should identify the affected claim or artifact, source, spatial and
temporal scope, and why the current interpretation is unsupported. Confirmed
corrections should update the relevant artifact, provenance record, public
language, and regression test where feasible. Prior results must not be
silently rewritten; release notes should identify interpretation-changing
corrections.

Security vulnerabilities and sensitive data must follow
`.github/SECURITY.md`, not a public dispute thread.

## Repository settings expected on GitHub

The default branch should require pull requests, passing CI and security
checks, resolved review conversations, and protection from force pushes and
deletion. Administrators should not bypass these controls for ordinary work.
These settings are hosted by GitHub and cannot be guaranteed by files in this
repository; maintainers must verify them periodically.

## Succession

If the current maintainer becomes unavailable, no contributor automatically
inherits authority. A transfer should be announced publicly, record the new
maintainer's scope, preserve license and attribution, review repository and
deployment access, and update governance, CODEOWNERS, security contacts, and
release credentials together.
