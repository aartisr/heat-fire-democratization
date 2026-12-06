# Urban Heat Democratization

[![CI](https://github.com/aartisr/urban-heat-democratization/actions/workflows/ci.yml/badge.svg)](https://github.com/aartisr/urban-heat-democratization/actions/workflows/ci.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-blue)
![Frontend Vite + React](https://img.shields.io/badge/frontend-Vite%20%2B%20React-0ea5e9)
![API FastAPI](https://img.shields.io/badge/api-FastAPI-10b981)

> The right to understand a life-threatening heat risk should not depend on whether a neighborhood can afford a specialist study.

<p align="center">
  <strong>See the evidence. Understand the limits. Help shape the response.</strong><br />
  A public-interest workspace for local heat, cooling access, and accountable climate action.
</p>

**Urban Heat Democratization** is an open, research-informed platform for turning urban heat from a remote technical signal into something people can inspect, question, teach, and act upon. It brings together maps, transparent scientific methods, scenario exploration, and an auditable local workflow so that a planner, student, educator, resident, or community organization can begin with the same essential question: **where is heat concentrated, who has the least access to relief, and what can be done first?**

New here? The [documentation guide](docs/README.md) offers a short path for residents, educators, planners, and reviewers. The [civic starter guide](docs/wiki/12-civic-starter-guide.md) shows how to turn a map observation and local knowledge into a question a community can bring to a public meeting.

This is not a claim that software alone can solve a public-health emergency. It is a practical contribution to a broader civic effort: making the evidence and reasoning needed for better heat decisions more legible and more widely available.

Official website: [urban-heat.ai-aarti.com](https://urban-heat.ai-aarti.com) · Copyright © 2026 [Aarti S Ravikumar](https://ai-aarti.com) · [Publication record](https://publications.ai-aarti.com/) · [MIT License](LICENSE)

## Cite and verify

Use [CITATION.cff](CITATION.cff) to cite the platform in research, teaching, reporting, or public proposals. For a substantive claim, cite the specific platform page and its linked method or source record as well; preserve the stated evidence boundary. The project’s machine-readable research brief is available at [`/ai.txt`](https://urban-heat.ai-aarti.com/ai.txt), with a concise reader-and-agent index at [`/llms.txt`](https://urban-heat.ai-aarti.com/llms.txt).

The open working manuscript, **The Right to Question the Map**, is available from the homepage as [PDF](docs/DEMOCRATIZING_URBAN_HEAT_RESILIENCE_JOURNAL.pdf), [editable Word](docs/DEMOCRATIZING_URBAN_HEAT_RESILIENCE_JOURNAL.docx), and [source Markdown](docs/DEMOCRATIZING_URBAN_HEAT_RESILIENCE_JOURNAL.md). It is a methods and perspective paper, not a peer-reviewed or validated intervention study. The Markdown is canonical; regenerate the Word edition with `python scripts/render_urban_heat_journal_docx.py` and the PDF with `python scripts/render_urban_heat_journal.py`, then run `node scripts/sync-journal-downloads.mjs`.

To contribute, start with [CONTRIBUTING.md](CONTRIBUTING.md), [Governance](GOVERNANCE.md), the auditable [open-source quality standard](docs/OPEN_SOURCE_STANDARD.md), and the [issue templates](.github/ISSUE_TEMPLATE). For help or sensitive reports, see [Support](.github/SUPPORT.md), the [Security policy](.github/SECURITY.md), and the [Code of conduct](.github/CODE_OF_CONDUCT.md).

## Begin in one minute

| If you are… | Start here | You will leave with… |
| --- | --- | --- |
| A resident, student, or first-time visitor | [Open the workspace](https://urban-heat.ai-aarti.com/) | A plain-language path from a local question to evidence and its limits. |
| A planner, educator, or community organization | [Explore cities](https://urban-heat.ai-aarti.com/cities) | Compare registered city packages, readiness context, map layers, and guided workflows. |
| A reviewer comparing cities | [Open the city directory](https://urban-heat.ai-aarti.com/cities) | Move between Boston and New York City without losing the active city, source context, or readiness state. |
| A researcher or technical reviewer | [Read the methods and interpretation](docs/wiki/03-science-and-interpretation.md) | The reasoning, terminology, provenance expectations, and boundaries behind the interface. |
| A potential city partner | [Read the onboarding guide](docs/wiki/05-city-onboarding-and-partnership.md) | A progressive path from a boundary to locally accountable evidence. |

**The shortest credible demo:** open Boston → inspect the layers and their
source context → compare a benchmark scenario → review what is planning-only
and what would require local validation.

## Search, AI discovery, and GitHub Pages

The project ships an ethical, reusable discovery layer for conventional search, answer engines, AI search, and social previews: descriptive metadata, self-referential canonical URLs, crawl directives, sitemaps, Schema.org entities, page-specific browser metadata, and a repository citation record. The static GitHub Pages field guide adds substantive, accessible context and links readers to primary methods and source materials; it deliberately avoids thin doorway pages, keyword stuffing, or artificial link schemes that can harm search visibility.

The deployment identity lives in [seo/site.config.json](seo/site.config.json). The public-page registry lives in [seo/discovery-pages.json](seo/discovery-pages.json): add or revise a record there whenever a public route or GitHub Pages guide changes. Before deploying a fork or a custom domain, replace the site, repository, GitHub Pages, author, and contact URLs in the site config. For the frontend, set `VITE_SITE_URL` to the same canonical primary URL at build time; if unset, it uses `https://urban-heat.ai-aarti.com`.

```bash
# Preview the deployable GitHub Pages companion locally
node scripts/build-github-pages.mjs
node scripts/check-github-pages.mjs
```

```bash
# Regenerate canonical sitemap, structured manifest, AI briefs, Atom feed,
# and both IndexNow host URL lists. This runs automatically before every web build.
cd web && npm run discovery:refresh

# Fail if a page registry change has not been generated into its public artifacts.
cd web && npm run discovery:check
```

The [GitHub Pages workflow](.github/workflows/pages.yml) deploys it automatically on a `main` branch push once GitHub Pages is enabled in the repository’s **Settings → Pages → Source: GitHub Actions**. Submit both primary and companion sitemaps to Google Search Console and Bing Webmaster Tools after the public URLs are live. Search rankings cannot be guaranteed, but the implementation is designed around the practices search engines and AI systems can reliably consume.

For AI and research discovery, the frontend also serves [`/llms.txt`](web/public/llms.txt), [`/ai.txt`](web/public/ai.txt), [`/humans.txt`](web/public/humans.txt), and an Atom feed at [`/feed.xml`](web/public/feed.xml). These are helpful machine-readable signposts, not ranking tricks. `npm run discovery:refresh` regenerates the sitemap, Schema.org manifest, AI briefs, feed, and IndexNow lists from the page registry; it does not promise rankings or replace substantive, accurate content.

## The problem is urgent—and unequal

Extreme heat is not experienced evenly across a city. Shade, tree canopy, building materials, pavement, access to cooling, public space, housing conditions, and historic investment patterns can all shape who bears the greatest burden. Yet the ability to analyze that burden is often concentrated in a small number of institutions, tools, and consulting workflows.

That gap has consequences. A heat map without context can make inequity look inevitable. A technical model without provenance can make authority look like evidence. A proposed intervention without a transparent tradeoff can leave the people most affected out of the decision.

This project starts from a modest, demanding premise: **public-interest climate decisions deserve methods that are understandable enough to be challenged and rigorous enough to be useful.**

## What we are building

Urban Heat Democratization is a city-agnostic planning platform with three connected tasks:

1. **Observe** — make heat layers, cooling-access signals, and spatial patterns visible.
2. **Understand** — explain potential bottlenecks and tradeoffs using inspectable graph, spectral, resistance, reliability, and raster workflows.
3. **Deliberate** — support structured, cost-aware *what-if* conversations about mitigation while retaining provenance, caveats, and an audit trail.

The goal is not merely a more beautiful heat map. The goal is a better public conversation before scarce resources are committed.

```mermaid
flowchart LR
    A[Heat is felt locally] --> B[Evidence is made visible]
    B --> C[Methods and limits are explained]
    C --> D[Options are compared openly]
    D --> E[Communities and institutions deliberate]
    E --> F[More accountable heat action]
```

## A promise of intellectual honesty

The credibility of this work rests on limits stated plainly. This repository does **not** present a benchmark as a measured local outcome, a proxy as a health result, or an aspirational feature as a deployed capability.

| What is true today | What it does *not* mean |
| --- | --- |
| Boston and New York City are registered study packages with city-specific boundaries, thermal evidence, and local overlays. | Neither is a procurement-ready, city-calibrated intervention optimizer. |
| Scenario planning supports disciplined comparison and discussion. | Scenario benefits and allocations are not validated city-specific engineering predictions. |
| New cities can be onboarded through the shared contract and local package records. | Chicago, Los Angeles, Houston, custom geographies, and future presets are not bundled studies until their own packages pass the contract. |
| Live thermal adapters can refresh city-ready payloads when configured. | The app does not perform raw satellite-scene processing internally. |

We consider this candor part of the product. It shows users where evidence is strong, where it is provisional, and where local knowledge must lead.

> **A note on ambition:** this project seeks work worthy of serious public,
> scientific, and civic scrutiny. It does not claim awards, consensus, or
> impact that has not been independently established. Its standard is simpler
> and more demanding: make every claim inspectable and every limitation visible.

## Why this could matter

The most important innovation here is not a single algorithm. It is an institutional design choice: connect scientific reasoning to ordinary civic use without hiding either the science or its uncertainty.

- An educator can use Boston to teach why a hot surface is not the whole story.
- A neighborhood advocate can ask what a highlighted area means, where it came from, and what it leaves out.
- A city team can use scenarios to make tradeoffs explicit before treating them as commitments.
- A researcher can inspect and extend the methods rather than receiving a black-box score.
- A future city partner can begin with a boundary and add evidence progressively instead of waiting for a complete proprietary system.

That is the democratic ambition: not to replace expertise, but to make expert evidence more accountable to the people whose lives it affects.

## Start here

Repository layout: the project plans and architecture notes are in
[docs/project](docs/project), historical reports are in
[docs/archive](docs/archive), and one-off utilities are in
[scripts/legacy](scripts/legacy). The root holds the README, citation and
contribution files, build manifests, and deployment configuration.

The project wiki is the fullest account of the mission, methods, evidence standard, practical workflows, and roadmap:

- [Urban Heat Democratization Wiki](docs/wiki/README.md)
- [Why urban heat must be democratized](docs/wiki/01-the-case-for-democratization.md)
- [How the platform works](docs/wiki/02-platform-and-workflows.md)
- [Methods, interpretation, and limits](docs/wiki/03-science-and-interpretation.md)
- [Evidence, provenance, and responsible use](docs/wiki/04-evidence-and-responsible-use.md)
- [City onboarding and community partnership](docs/wiki/05-city-onboarding-and-partnership.md)
- [Roadmap, governance, and contribution](docs/wiki/06-roadmap-governance-and-contribution.md)
- [Technical reference](docs/wiki/07-technical-reference.md)
- [Glossary](docs/wiki/GLOSSARY.md)

Every public-facing surface—including the app toolbar, homepage, GitHub Pages field guide, and AI-readable project summary—links back to this wiki and its most relevant sections. This helps readers reach the primary methods and evidence, while keeping the links useful rather than artificially repetitive.

## Platform snapshot

| Dimension | Current implementation |
| --- | --- |
| Experience | Interactive atlas, scenarios, exports, city onboarding, and run tracking |
| Scientific core | Python workflows for graphs, spectra, resistance, reliability, percolation, and rasters |
| Operational model | FastAPI service, local SQLite runtime queue, JSON mirrors, and CI validation |
| Primary bundled experience | Boston and New York City study packages; Boston also has research/classroom package variants |
| Expansion model | Upload-first or catalog city onboarding with progressive, contract-checked data readiness |

## Current experience highlights

The public interface is deliberately designed as a guided research workspace,
not a dashboard that asks people to decode everything at once.

- **Start with a question.** The overview leads with the public-interest
  purpose, a direct route into Boston, and plain-language evidence limits.
- **Choose a city explicitly.** Boston and New York City each resolve their
  own study package, boundary, sources, and limitations; the city directory
  keeps the active city visible while you move between atlas, readiness, and
  scenarios.
- **Open the atlas when it is useful.** The full-screen map begins with an
  unobstructed view. A compact **Map layers** control exposes short, labelled
  toggles; deeper sources and research details are available on request.
- **Keep impact claims honest.** Planning previews describe a shift in
  priority geometry. They are not presented as measured cooling or causal
  effects. See the [impact evidence protocol](docs/IMPACT_EVIDENCE_PROTOCOL.md).
- **Use the mitigation lab in context.** Its compact grid controls support
  rapid sketching, while its cooling-access teaching graph uses the same
  canonical graph-metric evaluator as the production pipeline and Robustness
  Lab. This confirms computational parity for the declared teaching graph—not
  a city-specific intervention forecast.
- **Make the science readable.** The city and scenario pages pair technical
  formulas with plain-language explanations and evidence labels rather than
  making the mathematics a gatekeeper.
- **Work on any screen.** The shared application shell changes from a desktop
  sidebar to a full-width mobile header, preserving readable navigation rather
  than squeezing labels into a narrow rail.

For a guided explanation of the main workflows, see [Platform and Workflows](docs/wiki/02-platform-and-workflows.md).

## Architecture

```mermaid
flowchart LR
    U[Residents, educators, planners, researchers] --> W[React / TanStack web app]
    W --> A[FastAPI service]
    A --> C[Scientific Python core]
    C --> D[Bundled and local city evidence]
    A --> S[SQLite runtime store]
    A --> J[Inspectable JSON mirrors]
    D --> B[Bundled Boston artifacts]
    D --> R[Runtime city uploads and adapters]
```

| Layer | Responsibility | Location |
| --- | --- | --- |
| Experience | Maps, city exploration, scenarios, exports, and run views | `web/` |
| Service | API contracts, coordination, runtime state, workspace rules | `api/` |
| Scientific core | Domain logic for graphs, spectra, reliability, reports, rasters | `core/` |
| Evidence | Bundled city artifacts, cost references, package metadata | `data/` |
| Mutable runtime | Onboarded cities, queued runs, mirrors, and SQLite | `data/runtime/` |

## Quickstart

Requirements: Python `3.12` and Node.js `22+` (the frontend lockfile includes
dependencies that require the current Node 22 runtime).

```bash
make setup
```

`make setup` recreates the project-local `.venv` with the pinned Python 3.12
interpreter. If an older environment was activated, run `deactivate` first,
then activate the newly created environment after setup completes:

```bash
source .venv/bin/activate
python --version
```

Generated Python environments and package metadata are intentionally excluded
from Git; each contributor builds them locally with `make setup`.

Then use two terminals:

```bash
make api
```

```bash
make web
```

Open the Vite address shown in the terminal, begin with Boston, then explore the map layers, scenarios, city onboarding, and run record.

Useful checks:

```bash
make test
make build
make quality
make validate-packages
make validate-city-catalog
python scripts/check_repository_hygiene.py
```

## Deploy on Vercel

The repository includes a single-project Vercel configuration for the Vite web
application and FastAPI endpoints under `/api`. It is ready for a public,
serverless demonstration and keeps its runtime limits visible: scratch state is
not presented as durable research storage, interval workers are not assumed to
survive, and lightweight demonstration runs complete inline.

See [vercel.json](vercel.json) for the current build and routing configuration.
The deployment remains a demonstration; durable production storage and jobs
require separate infrastructure.

## Current capability boundaries

- Boston and New York City have registered city-specific study packages with
  boundaries, thermal evidence, overlays, provenance, and explicit limitations.
- `boston-research` and `boston-classroom` are package variants, not two independent city datasets.
- Chicago, Los Angeles, Houston, custom geographies, and future cities remain
  upload-first onboarding presets until their own evidence packages pass the
  shared contract. NYC is ready with limitations; it is not a fully calibrated
  intervention or health-impact study.
- Scenario outputs are benchmark-based exploration aids. They are not a validated, city-specific optimization or procurement engine.
- Runtime data is local-first, stored in SQLite and mirrored JSON under `data/runtime/`.

For the maintained feature-level record, see [Implementation Status](docs/IMPLEMENTATION_STATUS.md).

## Authorship and AI acknowledgement

AI tools supported acceleration tasks during development, including drafting, refactoring, testing support, and documentation refinement. The original idea, research direction, solution design, mathematical framing, and project intent are authored by [Aarti Sri Ravikumar](https://ai-aarti.com).

## An invitation

This is an open invitation to the community: learn how urban heat is measured, understand the forces that can make one street feel different from another, and appreciate both the power and limits of the evidence. You do not need to be a modeler to participate meaningfully. Start with the atlas, ask what each layer means, compare the assumptions behind a scenario, and bring what the map cannot know on its own.

If this project is useful, the right response is not admiration—it is careful use, critique, local validation, and collaboration. Bring better data. Bring community knowledge. Challenge weak assumptions. Help shape the questions, priorities, and actions that follow. The purpose is not simply to help people see urban heat; it is to help them influence how their city responds to it.

The work is only successful when more people can participate, with clarity and dignity, in decisions about how their city stays livable.
