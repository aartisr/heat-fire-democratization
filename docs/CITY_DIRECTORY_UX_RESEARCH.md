# City directory UX research and interaction contract

## Purpose

The city page is the entry point for a multi-city study. It must help a first-time visitor answer three questions quickly:

1. Which cities can I explore now?
2. What evidence is actually available for each city?
3. What is the next honest step for a city that is not ready yet?

The page now uses a searchable collection of city cards as the primary chooser. The audit table, onboarding form, and onboarding pipeline remain available below it for users who need operational detail.

## Research-backed decisions

### Use a collection for discovery, not a dense table

Cards are appropriate for a collection of related subjects when each item is a self-contained summary and an entry point to more detail. The city cards therefore contain the city name, region, population, evidence status, and the next action. The table remains an audit view rather than the first interaction.

Source: [USWDS Card](https://designsystem.digital.gov/components/card/)

### Make readiness visible before the user opens a map

The status is intentionally plain language:

- **Ready to explore** means a bundled study package is available now.
- **Needs local data** means the city identity is present, but local boundary or evidence inputs still need to be supplied and validated.

The card also shows evidence badges. These are not scores and do not imply scientific equivalence between cities; they communicate availability only.

### Search and filters are explicit, reversible controls

The search field is labeled and does not submit or navigate automatically. Filters are visible buttons with pressed state, and clearing a search cannot destroy any work. This follows the principle that selection controls should make the available choices and current state legible.

Source: [USWDS Select guidance](https://designsystem.digital.gov/components/select/)

### Comparison is bounded and optional

Users can compare up to three cities. The limit keeps the comparison readable and avoids turning a city chooser into an unreadable matrix. Comparison is additive and reversible: selecting a city does not navigate away, and “Clear comparison” is always available.

### Keep operational detail available without making it the default

The onboarding pipeline and catalog table are still rendered below the directory. This preserves the needs of analysts and maintainers without forcing every visitor to parse implementation detail before choosing a city.

### Treat map controls as a separate layer of interaction

The directory chooses the study context; the city detail page owns map navigation, layer visibility, and evidence inspection. Search and navigation should not be mixed with map-layer controls. Map interfaces should keep standard controls legible and use explicit layer styling and toggles.

Sources: [Mapbox interaction guidance](https://docs.mapbox.com/help/getting-started/map-developer-journey/configure-interactions/), [Mapbox map design](https://docs.mapbox.com/help/dive-deeper/map-design/)

## Extensibility contract

Adding a city should require catalog and package data, not a new JSX branch. The directory derives its cards from `listCities()` and `listCityExperiences()`:

- city identity and descriptive fields come from the city catalog;
- readiness comes from whether the city has a bundled experience;
- evidence badges come from the experience contract;
- the route uses the canonical city ID for navigation and prefetching;
- onboarding continues through the shared pipeline.

If a new evidence state is introduced, add it to the shared API/type contract first, then map it to a user-facing label and style here. Do not infer scientific readiness from a city name, geographic region, or hard-coded list.

## Validation checklist

- Search matches city name, region, and canonical ID.
- Filters preserve the current search and expose an empty state when nothing matches.
- Compare state is keyboard reachable, announced with `aria-pressed`, limited to three, and clearable.
- Ready and not-ready cards use different actions and honest evidence labels.
- Cards reflow from a multi-column grid to a single-column mobile layout.
- Existing onboarding form, audit table, and city detail links remain available.
- Frontend unit tests, TypeScript checks, lint, and production build pass.
- Browser tests that require live city APIs must run with the API service available on port 3001; a static preview alone cannot validate those data-backed flows.

## Future research slices

1. Add a visual map thumbnail per city only after thumbnails are generated from the same registered boundary package used by the detail page.
2. Add a true comparison route when users need synchronized maps or evidence layers; do not overload the card comparison with map semantics.
3. Add accessible announcement coverage for API loading, empty, and error states in the directory.
4. Run moderated usability testing with a first-time civic user and a data steward before changing the vocabulary again.
