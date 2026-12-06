# Urban Heat Democratization Wiki

> 🌐 **Interactive Live Application:** Explore the live heat atlas, transparent mitigation scenarios, and GIS tools on the official platform: [urban-heat.ai-aarti.com](https://urban-heat.ai-aarti.com/) | [Boston Study](https://urban-heat.ai-aarti.com/cities/boston) | [Scenario Lab](https://urban-heat.ai-aarti.com/scenarios) | [Solution Suite](https://urban-heat.ai-aarti.com/solution-suite) | [Mitigation Lab](https://urban-heat.ai-aarti.com/mitigation-lab)


## A field guide for open, accountable urban-heat action

> Authored by [Aarti S Ravikumar](https://ai-aarti.com) · The canonical living platform is [urban-heat.ai-aarti.com](https://urban-heat.ai-aarti.com/).

This wiki explains what the project is, why it exists, how to use it responsibly, and how to help it grow. It is written for residents, community organizations, educators, public agencies, students, researchers, designers, and engineers. It is also a public contract: it separates evidence from interpretation, current capability from future ambition, and an exploratory result from a decision that requires local validation.

> **Read this wiki as an invitation to participate, not an instruction to defer.**
> The point of accessible science is to make better questions possible: What is
> this map showing? Whose experience is missing? What would need to be true
> before public money is committed?

## Choose your starting point

| Your question | Best first page |
| --- | --- |
| Why does public access to heat evidence matter? | [The case for democratizing urban heat](01-the-case-for-democratization.md) |
| How do I navigate the app without getting lost? | [Platform and workflows](02-platform-and-workflows.md) |
| What do the formulas and map layers actually mean? | [Science and interpretation](03-science-and-interpretation.md) |
| Can you show me graph theory with a small, concrete example? | [A practical graph-theory worked example](08-graph-theory-worked-example.md) |
| What can I safely conclude from a scenario or impact preview? | [Evidence and responsible use](04-evidence-and-responsible-use.md) |
| How could my city participate responsibly? | [City onboarding and partnership](05-city-onboarding-and-partnership.md) |
| How do I use this with my community or public team? | [Civic starter guide](12-civic-starter-guide.md) |

## Read in this order

1. [The case for democratizing urban heat](01-the-case-for-democratization.md)
2. [Platform and workflows](02-platform-and-workflows.md)
3. [Science and interpretation](03-science-and-interpretation.md)
4. [Evidence and responsible use](04-evidence-and-responsible-use.md)
5. [City onboarding and partnership](05-city-onboarding-and-partnership.md)
6. [Civic starter guide](12-civic-starter-guide.md)
7. [Roadmap, governance, and contribution](06-roadmap-governance-and-contribution.md)
8. [Technical reference](07-technical-reference.md)
9. [Glossary](GLOSSARY.md)
10. [Urban Thermal Math Deep Dive](../Urban_Thermal_Math_Deep_Dive.md) — the equation-level companion, with assumptions and interpretation notes.
11. [A Practical Graph-Theory Worked Example](08-graph-theory-worked-example.md) — a four-cell example from map to question.
12. [Spectral Theory Contract](09-spectral-theory-contract.md) — exact guarantees, implementation scope, and validation boundaries.
13. [Repeatability and Real-World Validation](10-repeatability-and-real-world-validation.md) — what is repeatable now and the pathway to responsible field use.
14. [Help Operationalize Urban Heat Democratization](11-community-and-mentor-invitation.md) — roles for community members, mentors, public agencies, and partners.

## The short version

Heat is a physical hazard, but access to the tools that explain it is a social question. This project makes the reasoning path more visible: from local evidence, to interpretable spatial analysis, to clearly bounded mitigation options. It is designed to expand the circle of people able to ask informed questions—not to pretend that a dashboard can substitute for community partnership, public health practice, engineering review, or democratic decision-making.

## An invitation to learn and influence

This is a place for the community to learn about urban heat: how heat patterns are observed, what a map can and cannot say, and why decisions about shade, cooling, public space, housing, and investment require public attention. Explore the atlas; ask for the source, date, and limitation of a layer; compare what a scenario assumes; and share local knowledge that the data misses. Understanding is the first form of participation. The next is helping to influence the questions asked, the priorities set, and the actions taken.

> **Begin in the living workspace:** [explore the Urban Heat Democratization platform](https://urban-heat.ai-aarti.com/), [open the Boston study](https://urban-heat.ai-aarti.com/cities/boston), or [compare transparent scenarios](https://urban-heat.ai-aarti.com/scenarios). This wiki is the durable context for those interactive experiences.

## Project truth at a glance

| Topic | Current status |
| --- | --- |
| Bundled study cities | Boston and New York City, each with its own boundary, thermal package, overlays, provenance, and limitations |
| Future cities | Upload-first onboarding and presets until each city passes the shared contract |
| Scenarios | Benchmark-based and transparent; not calibrated local predictions |
| Mitigation Lab | Synthetic priority exploration plus a shared, bounded teaching-graph metric contract; not a Boston intervention forecast |
| Live thermal data | Configured city-ready adapters; no raw-scene API pipeline |
| Persistence | Local SQLite runtime store with JSON mirrors |

## Related documentation

- [Documentation Guide](../README.md)
- [Boston Study Guide](../BOSTON_STUDY_GUIDE.md)
- [City onboarding and partnership](05-city-onboarding-and-partnership.md)
- [Civic Starter Guide](12-civic-starter-guide.md)
- [Live Thermal Setup](../LIVE_THERMAL_SETUP.md)
- [bundled-data and provenance guide](../../data/README.md)
- [Research Sharing and Publication Strategy](../RESEARCH_SHARING_AND_PUBLICATION_STRATEGY.md)
- [Implementation Status](../IMPLEMENTATION_STATUS.md)

This repository directory is the maintained source for the [hosted GitHub wiki](https://github.com/aartisr/urban-heat-democratization/wiki). To render its pages into a local wiki checkout and validate every local document link, run `node scripts/render-github-wiki.mjs /path/to/wiki-checkout`. The GitHub Pages build also validates these links on each deployment.

---

### Connect with the Living Platform

- 🗺️ **[Boston Urban Heat Atlas](https://urban-heat.ai-aarti.com/cities/boston)** — Inspect Boston study layers and their sources, including modeled bottlenecks and cooling-access constraints.
- 🧪 **[Mitigation Scenarios](https://urban-heat.ai-aarti.com/scenarios)** — Compare benchmark what-if options and stated budget assumptions.
- 🛠️ **[Solution Suite & GIS Tools](https://urban-heat.ai-aarti.com/solution-suite)** — Explore supporting tools and their stated inputs and limits.
- 🔬 **[Interactive Mitigation Lab](https://urban-heat.ai-aarti.com/mitigation-lab)** — Place cooling actions on a fictional learning grid and inspect modeled reach; this is not a measured temperature or local cost-benefit result.
- 📈 **[Robustness & Science Lab](https://urban-heat.ai-aarti.com/robustness)** — Inspect spectral graph conductance, Fiedler vectors, and percolation dynamics.
- 🤝 **[Collaborate on Heat Action](https://urban-heat.ai-aarti.com/contact)** — Join research mentors, civic leaders, and community partners.
