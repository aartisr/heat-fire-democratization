"""Static architecture guardrails for the city-agnostic service boundary."""

from pathlib import Path
import json
import re


ROOT = Path(__file__).parents[1]


def _exported_function_source(source: str, function_name: str) -> str:
    """Return one exported TypeScript function without parsing the full TS grammar."""
    start = source.index(f"export async function {function_name}")
    next_export = source.find("\nexport ", start + 1)
    return source[start:next_export if next_export != -1 else len(source)]


def test_service_layer_has_no_city_identity_conditionals():
    service_files = [
        ROOT / "server.ts",
        ROOT / "server/cityData.ts",
        ROOT / "server/cityMaps.ts",
        ROOT / "server/heatSinkAnalysis.ts",
        ROOT / "api/routers/sensor_validation.py",
        ROOT / "core/osm_pipeline.py",
        ROOT / "core/city_strategies.py",
    ]
    forbidden = (
        "isBoston",
        'key === "boston"',
        'profile.id === "boston"',
        'default="boston"',
        'Query("boston"',
        '?? "boston"',
    )
    for path in service_files:
        source = path.read_text(encoding="utf-8")
        violations = [token for token in forbidden if token in source]
        assert not violations, f"{path.relative_to(ROOT)} contains identity logic: {violations}"


def test_node_server_is_composable_and_does_not_start_on_import():
    source = (ROOT / "server.ts").read_text(encoding="utf-8")
    assert "export function createApp()" in source
    assert "fileURLToPath(import.meta.url)" in source
    assert "httpServer.listen(PORT, HOST" in source


def test_map_study_edge_is_explicit_high_contrast_and_topmost():
    source = (ROOT / "web/src/components/city-heat-map.tsx").read_text(encoding="utf-8")
    assert 'id: "study-area-casing"' in source
    assert 'id: "study-area-line"' in source
    assert 'map.moveLayer(edgeLayerId)' in source
    assert 'updateLayerVisibility("study-area-casing", showStudyArea)' in source


def test_node_and_python_artifact_catalog_has_one_valid_source_of_truth():
    catalog = json.loads((ROOT / "data/artifact_catalog.json").read_text(encoding="utf-8"))
    assert catalog["schemaVersion"] == 1
    records = list(catalog["global"])
    for city_records in catalog["cities"].values():
        records.extend(city_records)
    ids = [record["id"] for record in records]
    assert len(ids) == len(set(ids))
    for record in records:
        assert all(record.get(key) for key in ("id", "name", "kind", "description", "relativePath"))
        assert (ROOT / record["relativePath"]).exists(), record["id"]

    node_source = (ROOT / "server/cityData.ts").read_text(encoding="utf-8")
    python_source = (ROOT / "core/city_experience.py").read_text(encoding="utf-8")
    assert "data/artifact_catalog.json" in node_source
    assert "data" in python_source and "artifact_catalog.json" in python_source


def test_city_scoped_frontend_reads_are_abortable_end_to_end():
    api_source = (ROOT / "web/src/lib/api.ts").read_text(encoding="utf-8")
    abortable_reads = (
        "getCity",
        "getCityExperience",
        "getCityMap",
        "getCityComparisonMap",
        "getCityLiveThermal",
        "getCityReadiness",
        "getCityPlannerValidation",
        "getCityBenchmarkSuite",
        "getCityTrustAudit",
        "getCityDataRegistration",
        "getCitySpectral",
        "listScenarios",
        "previewWhatIfScenario",
        "listRuns",
    )
    for function_name in abortable_reads:
        function_source = _exported_function_source(api_source, function_name)
        assert "signal?: AbortSignal" in function_source, function_name
        # One occurrence declares the signal; another must propagate it to the
        # request helper, whether as RequestInit or a positional argument.
        assert function_source.count("signal") >= 2, function_name

    route_contracts = {
        "web/src/routes/scenarios.tsx": (
            "getCityExperience(cityId, signal)",
            "getCityComparisonMap(cityId, signal)",
            "getCityBenchmarkSuite(cityId, signal)",
            "getCityPlannerValidation(cityId, signal)",
            "listScenarios(cityId, signal)",
            "previewWhatIfScenario(cityId, previewBudgetUsd, planningMode, undefined, signal)",
            "listRuns(cityId, signal)",
        ),
        "web/src/routes/city-detail.tsx": (
            "getCity(cityId, signal)",
            "getCityExperience(cityId, signal)",
            "getCityLiveThermal(cityId, signal)",
            "getCityMap(cityId, signal)",
            "getCityReadiness(cityId, signal)",
            "getCityTrustAudit(cityId, signal)",
            "getCityDataRegistration(cityId, signal)",
            "getCitySpectral(cityId, signal)",
            "listRuns(cityId, signal)",
            "listScenarios(cityId, signal)",
        ),
    }
    for relative_path, required_calls in route_contracts.items():
        route_source = (ROOT / relative_path).read_text(encoding="utf-8")
        for required_call in required_calls:
            assert required_call in route_source, f"{relative_path} must propagate cancellation to {required_call}"


def test_react_tables_receive_referentially_stable_data():
    table_sources = tuple((ROOT / "web/src").rglob("*.tsx"))
    for path in table_sources:
        source = path.read_text(encoding="utf-8")
        if "useReactTable(" not in source:
            continue
        table_data_expressions = re.findall(r"useReactTable\(\{.*?\bdata:\s*([^,\n]+)", source, re.DOTALL)
        assert table_data_expressions, path.relative_to(ROOT)
        for expression in table_data_expressions:
            unstable_tokens = ("?? []", ".filter(", ".map(", "[...")
            violations = [token for token in unstable_tokens if token in expression]
            assert not violations, (
                f"{path.relative_to(ROOT)} passes unstable data to useReactTable: "
                f"{expression.strip()} ({violations})"
            )


def test_scenario_city_scope_rejects_stale_results_and_defers_heavy_content():
    source = (ROOT / "web/src/routes/scenarios.tsx").read_text(encoding="utf-8")
    required_invariants = (
        "activeCityIdRef.current = nextCityId",
        "queryClient.cancelQueries",
        "if (activeCityIdRef.current !== variables.nextCityId) return;",
        "const allScenarios = useMemo(",
        ".filter((scenario) => scenario.cityId === cityId)",
        "const previewBudgetUsd = useDebouncedValue(budgetUsd, 250)",
        "function LazyDetails(",
        "{open ? renderContent() : null}",
    )
    for invariant in required_invariants:
        assert invariant in source, invariant

    regression_source = (ROOT / "web/tests/e2e/smoke.spec.ts").read_text(encoding="utf-8")
    assert "a completed request from the previous city cannot revert a newer city selection" in regression_source
    assert 'citySelector.selectOption("new-york-city")' in regression_source
    assert "await staleGenerationCompleted" in regression_source


def test_frontend_async_performance_contract_is_documented_and_indexed():
    contract = ROOT / "docs/FRONTEND_ASYNC_PERFORMANCE_CONTRACT.md"
    assert contract.exists()
    contract_source = contract.read_text(encoding="utf-8")
    for heading in (
        "City scope is a transaction boundary",
        "Cancellation is end-to-end",
        "Render inputs are referentially stable",
        "Expensive work is demand-driven",
        "Verification gates",
    ):
        assert heading in contract_source
    docs_index = (ROOT / "docs/README.md").read_text(encoding="utf-8")
    assert "FRONTEND_ASYNC_PERFORMANCE_CONTRACT.md" in docs_index
