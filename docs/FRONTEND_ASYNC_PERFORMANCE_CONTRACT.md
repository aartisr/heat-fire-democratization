# Frontend async performance contract

Status: implemented and enforced by `tests/test_architecture_contract.py`, frontend unit tests, Playwright smoke tests, and the repository performance budget.

This contract governs every city-scoped screen and every city added through the shared catalog. It is intentionally independent of Boston, New York City, or any other city identity.

## City scope is a transaction boundary

- A selected city is the scope for every scenario, map, readiness, audit, spectral, registration, run, and benchmark result shown on that screen.
- An asynchronous completion may update visible state only when its captured city still equals the active city.
- Changing city clears city-owned transient UI state and cancels obsolete city-scoped queries.
- Cached or returned records must be filtered or selected using the active city identifier before rendering.
- A newly onboarded city receives the same behavior through catalog identity and query keys; city-name conditionals are forbidden.

## Cancellation is end-to-end

- Every React Query function for a city-scoped read must consume its `AbortSignal`.
- The signal must reach the API request and the underlying `fetch` call.
- Caller cancellation must stop retries and must not be presented as an application error.
- Long-running deterministic previews remain bounded by an explicit timeout even when they are not superseded.

## Render inputs are referentially stable

- Stateful consumers such as TanStack Table must receive stable arrays and objects.
- Do not create fallback arrays, filtered arrays, or mapped arrays inline in `useReactTable` options.
- Derived table data must be a module-level immutable empty value, query-owned data, or a memoized derivation.
- A control update must not cause a consumer to interpret unchanged data as a new dataset.

## Expensive work is demand-driven

- Detailed maps, large geometry, charts, math renderers, and audit sections must not mount before the user requests them when they are secondary to the primary task.
- Rapid control changes must debounce preview-only network calculations where intermediate results have no user value.
- Heavy route code and map runtimes remain lazy-loaded and must satisfy the checked bundle budgets.
- Loading feedback may describe useful work, but it must not block unrelated controls.

## Controlled input integrity

- Free-form numeric editing must preserve the user's transient text draft instead of coercing an empty intermediate value back into the field.
- Validation acts on the numeric model; it does not fight the browser's editing sequence.
- Range inputs are exempt because they cannot enter an empty text state.

## Verification gates

The contract is not satisfied by code review alone. A change must pass:

1. `tests/test_architecture_contract.py` for cancellation, stable render inputs, scope isolation, lazy mounting, and documentation.
2. The stale-response Playwright test, which deliberately completes a Boston request after New York City is selected.
3. The complete desktop smoke suite, including concurrent scenario tests.
4. Frontend, server, and Python tests.
5. Production build, contrast, repository hygiene, city/package/deployment validators, and checked performance budgets through `make quality`.

Any exception requires a documented architecture decision, an equivalent automated guard, and evidence that the exception cannot reintroduce stale cross-city state or an unbounded render loop.
