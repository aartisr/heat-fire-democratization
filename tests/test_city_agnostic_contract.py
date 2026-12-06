"""Regression tests for city-agnostic service behavior."""

import asyncio

import httpx

from api.main import app
from core.city_strategies import resolve_planning_strategy
from core.osm_pipeline import build_osm_urban_heat_graph
from api.routers.sensor_validation import get_validation_stations


def test_planning_strategy_does_not_change_by_city_name():
    assert resolve_planning_strategy("boston") == resolve_planning_strategy("new-york-city")
    assert resolve_planning_strategy("chicago") == resolve_planning_strategy("custom")


def test_osm_graph_uses_registered_city_envelope_when_bbox_is_omitted():
    payload = build_osm_urban_heat_graph("New York City", buildings_sample=12)
    assert payload["status"] == "ready"
    assert payload["city"] == "New York City"
    assert payload["bbox"][0] < -74
    assert payload["bbox"][2] > -74


def test_osm_graph_requires_explicit_bbox_for_unknown_city():
    try:
        build_osm_urban_heat_graph("A City Not In The Registry", buildings_sample=12)
    except ValueError as exc:
        assert "bbox is required" in str(exc)
    else:
        raise AssertionError("unknown cities must not inherit another city's bbox")


def test_city_api_returns_registered_nyc_study_without_cross_city_fallback():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/heat-sink-analysis", params={"cityId": "new-york-city"})

    response = asyncio.run(request())
    payload = response.json()
    assert response.status_code == 200
    assert payload["cityId"] == "new-york-city"
    assert payload["available"] is True
    assert payload["summary"]["totalCells"] > 0


def test_heat_sink_api_without_city_id_is_not_a_hidden_boston_request():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/heat-sink-analysis")

    response = asyncio.run(request())
    payload = response.json()
    assert response.status_code == 200
    assert payload["cityId"] == "custom"
    assert payload["available"] is False


def test_generic_mitigation_baseline_is_city_keyed_and_does_not_claim_missing_data():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/mitigation-lab/baselines/new-york-city")

    response = asyncio.run(request())
    payload = response.json()
    assert response.status_code == 200
    assert payload["id"] == "new-york-city-study-aggregate"
    assert any("cooling_access.geojson" in item for item in payload["provenance"])


def test_sensor_validation_does_not_return_boston_stations_for_other_cities():
    payload = asyncio.run(get_validation_stations("new-york-city"))
    assert payload["city_id"] == "new-york-city"
    assert payload["count"] == 0
    assert payload["stations"] == []
    assert payload["status"] == "unavailable"
