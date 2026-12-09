"""Validate the canonical overlay manifest for every bundled city."""

import json
from pathlib import Path


ROOT = Path(__file__).parents[1]
BUNDLED_CITIES = ("boston", "new-york-city", "chicago", "los-angeles")


def load_feature_collection(relative_path: str) -> dict:
    path = ROOT / relative_path
    assert path.is_file(), f"registered overlay is missing: {relative_path}"
    payload = json.loads(path.read_text())
    assert payload.get("type") == "FeatureCollection", relative_path
    assert isinstance(payload.get("features"), list), relative_path
    assert payload["features"], relative_path
    return payload


def test_every_bundled_city_has_the_same_required_overlay_contract():
    for city in BUNDLED_CITIES:
        manifest_path = ROOT / "data" / "cities" / city / "metadata" / "map_layers.json"
        manifest = json.loads(manifest_path.read_text())
        layers = manifest["layers"]

        assert manifest["schemaVersion"] == 1
        assert manifest["cityId"] == city
        assert "boundary" in manifest
        assert {"cheeger", "coolingAccess"} <= set(layers)
        assert "actionReadiness" in layers or {"graphCoolingAccess", "coolingAccess"} <= set(layers)

        load_feature_collection(manifest["boundary"])
        load_feature_collection(layers["cheeger"])
        cooling = load_feature_collection(layers["coolingAccess"])

        if "actionReadiness" in layers:
            action = load_feature_collection(layers["actionReadiness"])
            assert all("street_intervention_signal" in feature.get("properties", {}) for feature in action["features"])
        else:
            graph = load_feature_collection(layers["graphCoolingAccess"])
            assert (
                len(graph["features"]) == len(cooling["features"])
                or all(
                    isinstance(feature.get("properties", {}).get("temperatureC"), (int, float))
                    and isinstance(
                        feature.get("properties", {}).get("coolingAccessScore", feature.get("properties", {}).get("cooling_access_score")),
                        (int, float),
                    )
                    for feature in cooling["features"]
                )
            )
            if len(graph["features"]) == len(cooling["features"]):
                assert all("temperatureC" in feature.get("properties", {}) for feature in graph["features"])


def test_render_contract_is_shared_and_bounds_only_the_initial_api_payload():
    contract = json.loads((ROOT / "data" / "render_contract.json").read_text())
    assert contract["schemaVersion"] == 1
    assert contract["maxApiOverlayFeatures"] > 0
    assert 0 < contract["maxThermalDisplayCells"] <= 5_000
    assert "lazy-loaded" in contract["description"]

    python_source = (ROOT / "core" / "city_maps.py").read_text()
    node_source = (ROOT / "server" / "cityMaps.ts").read_text()
    assert "render_contract.json" in python_source
    assert "data/render_contract.json" in node_source
    assert "actionReadinessUrl" in python_source
    assert "actionReadinessUrl" in node_source


def test_production_access_control_does_not_enable_demo_credentials(monkeypatch):
    from api.access_control import AccessControl

    monkeypatch.setenv("VERCEL", "1")
    monkeypatch.delenv("UHD_ACCESS_TOKENS", raising=False)
    monkeypatch.delenv("UHD_ENFORCE_AUTH", raising=False)
    control = AccessControl.from_env()
    assert control.enforce_auth is True
    assert control.token_map == {}
