# GENIUS Olympiad Rubric Alignment

## Urban Heat Commons

This document maps the Urban Heat Commons project to every published rubric theme that applies to its intended submission: **Coding**, **Artificial Intelligence**, and **Science**. It is written as an evidence guide for judges, presenters, reviewers, and future contributors.

The project is intentionally more than a visual demo. It is a transparent, typed, extensible decision-support system that connects environmental measurements, heat inequity, community observations, wildfire planning scenarios, intervention modeling, and an accessible public-facing experience.

> Rubric reference: [GENIUS Olympiad disciplines and rubrics](https://geniusolympiad.org/disciplines.html#item-1-10)

## Judge evidence matrix

The current official Coding rubric evaluates Presentation Skills, Knowledge of
Coding, Development & Methodology, Code Efficiency, End Product Quality and
Performance, Novelty & Innovation, and Overall impression. The current Science
rubric evaluates Presentation, Poster Organization, Background Knowledge,
Environmental Relevance, Scientific Process and Data Management, Solution and
Innovation, and Overall Expression. The project is strongest as a Coding
submission with a scientifically grounded environmental application; it must
not present a software prototype as peer-reviewed scientific validation.

| Rubric demand | Demonstrable evidence | Release gate |
| --- | --- | --- |
| Presentation | `/methods` → `/explorer` → `/simulator` → `/equity-grid` → `/reports` | A judge can follow the complete evidence-to-action loop in five minutes |
| Coding knowledge | Shared Zod contracts, typed Hono client, React Query/Zustand separation, pure domain modules | `npm run lint` passes |
| Development methodology | Ports/adapters, plugin registries, city asset catalog, onboarding guide, deterministic tests | `npm run quality` passes |
| Efficiency | Lazy routes, virtualized grid, separated map vendor chunks, cancellable city asset loading | Build completes and map assets are scoped by city |
| End-product quality | Responsive UI, fallback map layers, retry states, tooltips, keyboard/focus behavior, source labels | Manual desktop/mobile/reduced-motion checklist complete |
| Novelty | One inspectable workflow joining thermal evidence, equity screening, interventions, and community feedback | Every novel claim is paired with a concrete demo path |
| Scientific process | Source ledger, QA masks, independent sensor comparison, explicit limitations, reproducible processing scripts | No measured/causal claim is presented without source and status |
| Environmental relevance | Heat adaptation, canopy, cooling access, energy, and wildfire-planning context | Environmental benefit and trade-offs are stated in plain language |

The matrix is intentionally evidence-based. “Exceeding” a rubric means making
the work easy to inspect and defend; it does not mean claiming that a prototype
has established causal effects or operational emergency reliability.

## Quality command

Run the full repository gate before a judging build:

```bash
npm run quality
```

This runs the test suite, strict TypeScript checking, the production build, and
patch hygiene checks in one repeatable command.

## Executive case for excellence

Urban Heat Commons is designed to exceed the rubric baseline in six ways:

1. **It makes the problem legible.** A guided evidence-to-action journey turns complex geospatial data into a clear human decision loop.
2. **It makes the implementation inspectable.** Shared schemas, pure domain services, explicit ports, adapters, plugin registries, and documented deployment boundaries make the system auditable rather than magical.
3. **It makes the analysis actionable.** Users can move from hotspot identification to intervention comparison, equity impact, cost, energy, and residents protected.
4. **It treats communities as participants.** Citizen heat observations and community sensor records create a feedback loop instead of positioning residents as passive data subjects.
5. **It is honest about uncertainty.** Demonstration data, planning scenarios, assumptions, limitations, and production-data requirements are labeled in the product and documentation.
6. **It is built for real use.** Responsive layouts, keyboard-accessible controls, progressive disclosure, request states, resilient API behavior, reduced-motion support, and Vercel-compatible deployment are part of the architecture.

## Project evidence map

| Evidence area | Primary location | What a judge can verify |
| --- | --- | --- |
| Problem framing and methods | `/methods` route, `src/pages/MethodsPage.tsx` | Research question, evidence chain, decision loop, assumptions, limitations, and validation plan |
| Spatial evidence | `/explorer` route, `src/widgets/map-viewport/UrbanHeatMap.tsx` | Thermal polygons, canopy, sensors, reports, wildfire planning scenarios, legends, focus interactions, and tract inspection |
| Intervention analysis | `/simulator` route, `src/pages/SimulatorPage.tsx`, `src/core/domain/` | Pure, repeatable cooling calculations and visible trade-offs |
| Equity analysis | `/equity-grid` route, `src/pages/EquityGridPage.tsx` | Search, filters, sorting, virtualized rows, tract metrics, and CSV export |
| Community validation | `/reports` route, reporting and sensor features | Submission, validation, persistence boundary, query invalidation, and feedback loop |
| Typed contracts | `src/shared/schemas/`, `src/server/app.ts` | Zod validation and end-to-end API types |
| Extensibility | `src/core/ports/`, `src/features/map-layers/plugin-registry.ts` | Replaceable repositories, data-source plugins, and map-layer plugins |
| Deployment and operations | `vercel.json`, `api/[...path].ts`, `README.md` | Public-registry install, Vercel routing, serverless-safe fallback, health route, and quality gates |
| Product explanation | `README.md`, this document | Reproducible setup, architecture, trade-offs, rubric evidence, and limitations |

## Coding rubric

### 1. Presentation Skills

**Rubric expectation:** Communicate the project clearly, demonstrate it effectively, and explain the design and implementation.

**How Urban Heat Commons exceeds the expectation:**

- The application has a deliberate presentation path: **Methods & Impact → Explorer → Simulator → Equity Grid → Reports**.
- Every major screen answers a different judge question: What is the problem? Where is it happening? What could help? Who benefits? How is the model checked by people on the ground?
- The interface uses plain-language labels such as “Neighborhood Priority Index,” “Residents Protected,” “Cooling Access,” and “Wildfire Watch.”
- Complex layers are progressively disclosed. Legends and alert panels do not permanently cover the map, especially on mobile.
- Loading, retry, empty, success, and error states communicate what the system is doing. A judge is not left guessing whether a request failed or is still in progress.
- Animated heat vapor and wildfire markers are explanatory visual cues, not decorative noise. Both are bounded, low-contrast, map-anchored, and disabled by reduced-motion preferences.
- The README includes a recommended demonstration sequence, setup commands, deployment instructions, architecture, API surface, persistence caveats, and quality gates.

**Demonstration proof:**

1. Start at `/methods` and state the research question and limitations.
2. Use `/explorer` to select a city and a high-priority tract.
3. Open `/simulator` and change one intervention at a time.
4. Use `/equity-grid` to verify the same tract in tabular form.
5. Use `/reports` to show how community observations close the evidence loop.

### 2. Knowledge of Coding

**Rubric expectation:** Demonstrate technical understanding and appropriate use of programming concepts.

**How Urban Heat Commons exceeds the expectation:**

- TypeScript is used across the client, API, schemas, and domain core.
- Shared Zod schemas validate city profiles, tracts, sensors, reports, wildfire events, API inputs, and simulation inputs.
- The browser client and Hono server share the API contract, reducing drift between frontend assumptions and backend behavior.
- React components are organized around feature and widget boundaries instead of a single monolithic page.
- TanStack Query owns server state; Zustand owns interaction state; domain calculations remain independent of React.
- MapLibre handles camera, basemap, projection, and native fallback behavior; deck.gl handles GPU-oriented thematic layers.
- D3 is isolated to the simulator visualization rather than mixed into the application shell.
- The API uses a Vercel adapter without duplicating the core Hono application.
- SQL access is parameterized, user-submitted text is rendered through React bindings, and validation occurs before persistence.

**Key implementation locations:**

- `src/core/domain/` — framework-independent scoring and simulation logic.
- `src/core/ports/` — repository and extension interfaces.
- `src/server/adapters/` — persistence implementations.
- `src/shared/schemas/` — shared runtime and compile-time contracts.
- `src/features/map-layers/plugin-registry.ts` — composable map-layer architecture.
- `api/[...path].ts` — deployment-specific Vercel adapter.

### 3. Development & Methodology

**Rubric expectation:** Show a sound development process, planning, testing, iteration, and responsible engineering decisions.

**How Urban Heat Commons exceeds the expectation:**

- The implementation plan records product decisions, user flows, architecture, data strategy, alternatives considered, and trade-offs.
- The architecture follows ports-and-adapters principles: repositories and data sources can change without rewriting domain logic or UI workflows.
- Deterministic demonstration data makes the evaluation repeatable across machines and presentation sessions.
- The system has explicit quality gates:

  ```bash
  npm run lint
  npm run build
  git diff --check
  ```

- API failures are handled as product states with retry behavior, not merely logged to the console.
- Vercel-specific request normalization and Node response handling are isolated at the deployment boundary.
- The application uses an in-memory fallback on serverless instances when a writable local database is unavailable, while documenting the requirement for managed persistence in production.
- New map capabilities, including wildfire scenarios and animated heat cues, are added through existing extension seams rather than coupled hacks.
- The codebase documents known limitations and explicitly distinguishes demonstration scenarios from live emergency data.

**Methodology artifacts:** `docs/implementation_plan.md`, `README.md`, domain modules, shared schemas, API routes, and the commit history.

### 4. Code Efficiency

**Rubric expectation:** Use resources efficiently and produce code that is maintainable and performant.

**How Urban Heat Commons exceeds the expectation:**

- Route-level code is lazy-loaded so the simulator, reports, and equity grid do not all load into the initial route.
- MapLibre and deck.gl are isolated into cacheable vendor chunks.
- The map viewport is memoized and deck.gl layers are rebuilt only when relevant inputs change.
- The equity grid is virtualized, preventing large datasets from creating one DOM node per record.
- Expensive derived values use `useMemo`; stable interaction handlers and bounded overlay lists reduce avoidable work.
- Animated heat vapor is CSS-compositor work over at most six hottest tracts; it does not use a React interval or per-frame state updates.
- Map movement uses requestAnimationFrame-coalesced screen projection updates.
- API reads accept cancellation signals, preventing stale city requests from continuing unnecessarily.
- Data views are bounded by filters, pagination, or virtualization as the dataset grows.
- `npm run build` completes successfully and produces a production bundle with the large-map dependencies separated into their own chunks.

**Performance transparency:** The build reports large vendor chunks for deck.gl and MapLibre because they are legitimate visualization dependencies. The architecture keeps those costs isolated and loads route-specific code only when needed.

### 5. End Product Quality & Performance

**Rubric expectation:** Deliver a polished, reliable, useful product rather than a fragile prototype.

**How Urban Heat Commons exceeds the expectation:**

- The application works as a complete loop: inspect evidence, model interventions, compare equity outcomes, export records, and accept community feedback.
- The UI is responsive across phones, laptops, and large desktop screens.
- Mobile overlays use bounded panels and progressive disclosure so controls do not block the map or table.
- Map failures have a graceful fallback path using native MapLibre GeoJSON layers.
- The API returns predictable responses and includes a health endpoint for deployment checks.
- Vercel deployment is supported through a public npm lockfile, a valid Node runtime declaration, a catch-all API adapter, and explicit SPA routing.
- The product avoids private-registry or private-repository dependencies.
- Forms have schema validation and visible status feedback.
- Empty states explain how to recover instead of presenting a blank screen.
- Accessibility is treated as a system concern: semantic buttons, focus-visible states, labels, status messaging, keyboard-compatible controls, and reduced-motion behavior are present across workflows.
- Temperature, HVI, income, canopy, population, and cost values are formatted consistently and remain easy to compare.

### 6. Novelty & Innovation

**Rubric expectation:** Present an original idea or a distinctive, meaningful implementation.

**How Urban Heat Commons exceeds the expectation:**

- It joins four normally separate experiences—GIS exploration, equity analysis, intervention modeling, and community reporting—into one evidence-to-action workspace.
- The product treats heat exposure as an equity problem, not only a temperature visualization problem.
- The same tract can be selected on the map, found in a ranked priority list, inspected in a virtualized table, and modeled in the simulator.
- The wildfire planning layer extends the heat story into an intuitive climate-risk context while clearly avoiding false claims of live emergency dispatch.
- Wildfire markers and thermal vapor are examples of explainable motion: animation communicates “active risk” and “thermal intensity” without changing the underlying data.
- The plugin registry makes novelty sustainable: future satellite products, smoke exposure, cooling access, or local hazard layers can be added without rebuilding the product shell.

## Artificial Intelligence rubric

Urban Heat Commons is not presented as an opaque AI product. This is a strength: the project uses transparent calculations and makes a clear distinction between deterministic decision support and future AI-assisted workflows. If an AI component is demonstrated, it must remain subject to the same validation and disclosure standards below.

### 1. Presentation Skills

- The product makes the input data, assumptions, outputs, and limitations visible.
- A judge can follow the complete decision loop without needing to infer hidden model behavior.
- Scenario controls expose cause and effect instead of returning an unexplained recommendation.
- The Methods & Impact page provides a natural explanation for any future AI-assisted interpretation layer.

### 2. Technical Implementation

- The application has typed contracts from UI to API and runtime validation at boundaries.
- Domain calculations are deterministic and testable independently of the interface.
- Data-source plugins provide explicit provenance and capability descriptions.
- Any future AI provider can be introduced behind a service boundary without giving it direct access to persistence or unrestricted UI mutation.
- The optional `GEMINI_API_KEY` is documented as a future integration point, not required for the deterministic demo to work.

### 3. Development Methodology

- The architecture separates evidence collection, normalization, domain calculation, presentation, and persistence.
- The project documents assumptions, trade-offs, failure states, and deployment constraints.
- A reproducible seed dataset allows a judge to compare outputs before and after a change.
- Human review remains part of the workflow: community reports and expert interpretation are not silently replaced by automation.

### 4. Cost Analysis

- The simulator exposes estimated cost per intervention and residents protected rather than optimizing only for temperature.
- Annual energy savings and equity-weighted outcomes are shown alongside the modeled thermal effect.
- The README documents infrastructure trade-offs, including embedded demonstration storage versus managed production persistence.
- External services are optional for the demonstration, limiting setup cost and vendor lock-in.

### 5. End Product Quality

- The product is deployable as a public Vercel application without private repository or registry references.
- It handles loading, timeout, retry, empty, and fallback states explicitly.
- The interface remains usable when data is incomplete or a map tile provider is unavailable.
- Outputs are inspectable, exportable, and connected to spatial context.

### 6. Novelty & Innovation

- The project uses computational assistance where it is most valuable: joining heterogeneous environmental and equity evidence into a decision workflow.
- It avoids the common failure mode of adding a chatbot without improving the underlying civic decision.
- Future AI can add natural-language explanation, scenario comparison, or data-quality triage while preserving the project’s transparent core.

## Science rubric

### 1. Presentation Skills

- The project begins with a clear environmental question: where is dangerous heat concentrated, who is most exposed, and which interventions can protect the most people fairly?
- The presentation path moves from observation to analysis to intervention to validation.
- Maps, tables, charts, and scenario outputs provide multiple ways to inspect the same claim.
- The UI labels planning scenarios and demonstration data so presentation clarity does not come at the expense of scientific honesty.

### 2. Poster Organization

The project can be presented as a concise poster or judging narrative with the following structure:

1. **Problem:** Urban heat is spatially uneven and socially unequal.
2. **Question:** How can cities prioritize cooling where exposure and vulnerability overlap?
3. **Data:** Surface temperature, canopy, imperviousness, demographic indicators, sensors, reports, and cartographic context.
4. **Method:** Normalize evidence, calculate priority, compare interventions, and validate with community observations.
5. **Result:** A ranked, explorable decision workspace with scenario trade-offs.
6. **Limitations:** Demonstration data is not live emergency data; model outputs require local validation.
7. **Impact:** Better targeting of cooling resources and clearer public accountability.

This structure is reflected directly in the application routes and the Methods & Impact page.

### 3. Background Knowledge

- The project explains surface temperature versus ambient temperature, heat vulnerability, canopy coverage, impervious surface, cooling access, and equity indicators.
- The data-source registry identifies the role of thermal imagery, canopy observations, census/equity data, sensors, and citizen reports.
- The simulator documents assumptions rather than presenting a simplified output as measured truth.
- The project distinguishes a surface-heat indicator from a public-health warning and distinguishes a wildfire planning scenario from an active emergency alert.

### 4. Environmental Relevance

- Urban heat is directly connected to climate adaptation, public health, energy demand, tree canopy, pavement, and access to cooling.
- The wildfire planning layer connects heat and fire risk without claiming unsupported real-time emergency status.
- The simulator evaluates interventions that cities can actually discuss: tree canopy, cool roofs, reflective pavement, and cooling centers.
- Equity is a first-class outcome, ensuring that environmental benefit is not evaluated only by average temperature reduction.

### 5. Scientific Process & Data Management

- Inputs are represented by typed schemas with explicit fields and enumerated values.
- API requests are validated before domain processing or persistence.
- The repository port permits a future managed spatial database without changing the analysis contract.
- Data-source plugins record provenance and describe what each source contributes.
- The demonstration dataset is deterministic, enabling repeatable judging and regression checks.
- Community observations provide a path for field validation and future calibration.
- The project documents that actual production deployment should use a managed database and locally validated data rather than treating seeded data as an authoritative live feed.

### 6. Creativity

- The project combines a civic map, equity table, intervention simulator, and community evidence loop in a single coherent product.
- It uses visual grammar intentionally: thermal colors encode intensity, teal encodes canopy, blue encodes community or municipal sensing, and animated vapor communicates heat without becoming a dashboard distraction.
- Wildfire scenarios are represented as map-anchored flame markers with containment, acres, status, and an explicit planning label.
- Progressive disclosure allows a rich system to remain calm and usable on small screens.

### 7. Analysis & Critical Thinking

- The project does not ask only “which place is hottest?” It asks “which places combine heat, vulnerability, canopy deficit, exposure, and limited cooling access?”
- Users can compare interventions across thermal effect, HVI, residents protected, cost, and energy savings.
- Filters, sorting, ranking, and export support independent inspection of the evidence.
- The architecture makes uncertainty and limitations visible instead of hiding them behind a single composite score.
- The project explicitly identifies what must be validated locally before policy or emergency use.

## Evidence and verification checklist

Before a judging session or release, verify the following:

- [ ] `npm install` succeeds using the public npm registry.
- [ ] `npm run lint` succeeds.
- [ ] `npm run build` succeeds.
- [ ] `/health` returns a healthy API response.
- [ ] `/explorer` loads a city and displays tract data.
- [ ] Thermal, canopy, sensor, report, and wildfire layers can be understood from the legend.
- [ ] Heat vapor is subtle, map-anchored, and absent when the thermal layer is hidden.
- [ ] Wildfire markers are animated, keyboard-focusable, and labeled as planning scenarios.
- [ ] `/simulator` visibly changes its outputs when assumptions change.
- [ ] `/equity-grid` supports filtering, sorting, selection, and export.
- [ ] `/reports` shows the community feedback workflow.
- [ ] Mobile layout is checked at a narrow phone width, a larger phone width, laptop width, and desktop width.
- [ ] Reduced-motion behavior is checked in the operating system/browser settings.
- [ ] No private registry, token, repository, or secret is required for deployment.
- [ ] Live emergency claims are not made from demonstration data.

## Recommended judge-facing closing statement

> Urban Heat Commons turns environmental data into a transparent public decision loop. It shows where heat and vulnerability overlap, lets users test practical cooling investments, keeps equity and cost visible, and creates a path for community validation. The product is technically inspectable, scientifically honest about uncertainty, accessible across devices, and architected so new cities, data sources, hazards, and validated AI capabilities can be added without rewriting the core.

## Limitations and responsible interpretation

This project is a decision-support prototype using deterministic demonstration data. It must not be presented as a live emergency-dispatch system, a replacement for official weather or fire guidance, or a substitute for local scientific validation. Before production policy use, the project should add validated local datasets, documented uncertainty intervals, managed persistence, source freshness metadata, independent domain review, and an operational incident/data-quality process.

Those limitations are not hidden from the user. They are part of the project’s scientific integrity and a deliberate demonstration of responsible engineering.
