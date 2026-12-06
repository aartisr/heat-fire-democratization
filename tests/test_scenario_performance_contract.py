"""Performance contracts for the city-agnostic scenario API."""

import asyncio
import json

import httpx

import api.main as api_main


def test_scenario_reads_do_not_construct_the_full_city_map(monkeypatch):
    """Lightweight planning reads must remain independent of GeoJSON payloads."""

    def fail_if_map_is_built(_city_id):
        raise AssertionError("scenario metadata must not construct the full city map")

    monkeypatch.setattr(api_main, "city_map_payload", fail_if_map_is_built)
    api_main._recommendation_evidence_context.cache_clear()

    async def request():
        transport = httpx.ASGITransport(app=api_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await asyncio.gather(
                client.get("/api/v1/scenarios", params={"city_id": "boston"}),
                client.get(
                    "/api/v1/scenarios/preview",
                    params={"city_id": "boston", "budget_usd": 350000, "planning_mode": "best_under_budget"},
                ),
            )

    scenarios_response, preview_response = asyncio.run(request())
    assert scenarios_response.status_code == 200
    assert isinstance(scenarios_response.json(), list)
    assert preview_response.status_code == 200
    assert preview_response.json()["cityId"] == "boston"


def test_comparison_map_contract_is_bounded_for_large_cities():
    api_main._serialized_city_comparison_map.cache_clear()
    serialized = api_main._serialized_city_comparison_map("new-york-city")
    payload = json.loads(serialized)

    assert len(serialized.encode("utf-8")) < 1_500_000
    assert len(payload["boundary"]) <= 1801
    assert payload["heatZones"]
    assert payload["accessZones"] == []
    assert "thermalSources" not in payload
    assert "heatGeojson" not in payload
