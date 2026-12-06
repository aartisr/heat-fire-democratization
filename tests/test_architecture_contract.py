"""Static architecture guardrails for the city-agnostic service boundary."""

from pathlib import Path
import json


ROOT = Path(__file__).parents[1]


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
