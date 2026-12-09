import pytest

from core.city_maps import city_map_payload


@pytest.fixture(scope="module")
def boston_payload() -> dict:
    return city_map_payload("boston")


@pytest.fixture(scope="module")
def nyc_payload() -> dict:
    return city_map_payload("new-york-city")


def test_boston_research_queue_points_are_geographic_coordinates(boston_payload: dict) -> None:
    """Queue selections must stay within Boston when passed to MapLibre."""
    payload = boston_payload
    bounds = payload["bounds"]

    assert bounds is not None
    for overlay in [*payload["heatZones"], *payload["accessZones"]]:
        assert overlay["points"]
        for point in overlay["points"]:
            assert bounds["minLng"] <= point["x"] <= bounds["maxLng"]
            assert bounds["minLat"] <= point["y"] <= bounds["maxLat"]


def test_boston_map_exposes_independently_ranked_decision_layers(boston_payload: dict) -> None:
    """Boston exports continuous Cheeger and cooling-access decision surfaces."""
    payload = boston_payload
    provenance = {layer["id"]: layer for layer in payload["layerProvenance"]}

    assert provenance["heat-bottleneck"]["scoreStatus"] == "ranked"
    assert provenance["cooling-access"]["scoreStatus"] == "ranked"
    assert provenance["cooling-access"]["distinctScoreCount"] >= 2
    assert payload["highlights"][1]["title"] == "Top low-access zone"
    assert payload["highlights"][1]["valueLabel"] == "score"


def test_boston_map_payload_does_not_expose_local_filesystem_paths(boston_payload: dict) -> None:
    payload = boston_payload
    public_paths = [
        *payload["artifactPaths"],
        *(layer["filePath"] for layer in payload["layerProvenance"] if layer["filePath"]),
        *(source["filePath"] for source in payload["thermalSources"]),
        *(source["metadataPath"] for source in payload["thermalSources"]),
    ]

    assert all(not path.startswith("/") for path in public_paths)
    assert all("/Users/" not in path for path in public_paths)


def test_boston_map_bounds_large_overlay_payloads_and_keeps_full_counts(boston_payload: dict) -> None:
    assert boston_payload["displayFeatureLimit"] == 1200
    assert boston_payload["fullAccessZoneCount"] >= len(boston_payload["accessZones"])
    assert len(boston_payload["accessGeojson"]["features"]) <= 1200


def test_boston_thermal_display_is_city_clipped_and_detail_preserving(boston_payload: dict) -> None:
    sources = boston_payload["thermalSources"]
    assert sources
    surface = sources[0]["surfaceGeojson"]["features"]
    # Sampling is based on the clipped city footprint, not the full satellite
    # swath. This prevents the observed layer from collapsing into a handful
    # of oversized cells while keeping the optional LISA diagnostic bounded.
    assert len(surface) > 1_000
    assert all(len(layer["geojson"]["features"]) <= 1_200 for layer in boston_payload["advancedLayers"])


def test_nyc_uses_the_generic_derived_action_readiness_contract(nyc_payload: dict) -> None:
    action = nyc_payload["actionReadinessGeojson"]
    heat = nyc_payload["heatGeojson"]
    assert action and action["features"]
    assert heat and heat["features"]
    assert all("street_intervention_signal" in feature["properties"] for feature in action["features"])
    assert all(feature["properties"]["truthStatus"] == "derived" for feature in action["features"])
    assert action["features"][0]["id"] != heat["features"][0]["id"]
