"""Regression tests for the deployed heat-sink API contract."""

import asyncio
import json
import time
from pathlib import Path

import httpx

import api.main as main_module
from api.main import MAX_INTERACTIVE_GRAPH_CELLS, app
from core.cities import city_release_stage


def test_vercel_rewrites_api_requests_to_python_function():
    config = json.loads((Path(__file__).parents[1] / "vercel.json").read_text())
    api_rewrite = next(item for item in config["rewrites"] if item["source"] == "/api/:path*")
    assert config["cleanUrls"] is True
    # cleanUrls routes extensionless destinations; retaining `.py` here makes
    # Vercel treat the rewrite as a static path instead of the Python function.
    assert api_rewrite["destination"] == "/api/main"


def test_vercel_includes_only_registered_runtime_city_assets():
    config = json.loads((Path(__file__).parents[1] / "vercel.json").read_text())
    include_files = config["functions"]["api/main.py"]["includeFiles"]
    assert len(include_files) <= 256
    assert "data/cities/**/boundary/*.geojson" in include_files
    assert "data/cities/**/metadata/*.json" in include_files
    assert "data/cities/**/thermal/**/*.npy" in include_files
    assert "data/cities/**/{boundary,context,guides,metadata,overlays,thermal}/**/*" not in include_files
    assert "/raw/" not in include_files
    assert "valid_mask" not in include_files


def test_heat_sink_analysis_route_returns_boston_payload():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get(
                "/api/v1/heat-sink-analysis",
                params={
                    "cityId": "boston",
                    "tau": "1.2",
                    "fiedlerWeight": "0.55",
                    "seamPermeability": "0.65",
                },
            )

    response = asyncio.run(request())
    payload = response.json()
    assert response.status_code == 200
    assert payload["available"] is True
    # Boston now uses the canonical promoted componentwise surface rather than
    # the retired 117-cell rollback grid.
    # The endpoint uses a serverless-safe cap so the pure-NumPy fallback and
    # local SciPy path expose the same bounded graph.
    assert payload["summary"]["totalCells"] == 1799
    assert payload["cellsGeojson"]["type"] == "FeatureCollection"
    centroids = {
        (feature["properties"]["centroid_lng"], feature["properties"]["centroid_lat"])
        for feature in payload["cellsGeojson"]["features"]
    }
    assert len(centroids) == 1799


def test_heat_sink_payload_cache_is_artifact_versioned_and_single_flight(monkeypatch):
    calls = 0

    def compute(city_id, tau, fiedler_weight, seam_permeability):
        nonlocal calls
        calls += 1
        return {"cityId": city_id, "parameters": [tau, fiedler_weight, seam_permeability]}

    main_module._cached_heat_sink_analysis_payload.cache_clear()
    main_module._heat_sink_cache_locks.clear()
    monkeypatch.setattr(main_module, "_compute_heat_sink_analysis_payload", compute)
    monkeypatch.setattr(main_module, "_heat_sink_artifact_version", lambda _city_id: (("artifact", 1, 10),))
    try:
        first = main_module._heat_sink_analysis_payload("boston")
        second = main_module._heat_sink_analysis_payload("boston")
        assert first == second
        assert calls == 1

        monkeypatch.setattr(main_module, "_heat_sink_artifact_version", lambda _city_id: (("artifact", 2, 10),))
        main_module._heat_sink_analysis_payload("boston")
        assert calls == 2
    finally:
        main_module._cached_heat_sink_analysis_payload.cache_clear()
        main_module._heat_sink_cache_locks.clear()


def test_heat_sink_route_does_not_block_health_checks(monkeypatch):
    def slow_payload(*args, **kwargs):
        time.sleep(0.2)
        return {"available": True, "cityId": args[0]}

    monkeypatch.setattr(main_module, "_heat_sink_analysis_payload", slow_payload)

    async def request_both():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            heat_request = asyncio.create_task(client.get("/api/v1/heat-sink-analysis", params={"cityId": "boston"}))
            await asyncio.sleep(0.02)
            started = time.perf_counter()
            health_response = await client.get("/api/health")
            health_elapsed = time.perf_counter() - started
            heat_response = await heat_request
            return health_response, health_elapsed, heat_response

    health_response, health_elapsed, heat_response = asyncio.run(request_both())
    assert health_response.status_code == 200
    assert health_elapsed < 0.15
    assert heat_response.status_code == 200


def test_every_bundled_city_has_a_bounded_serverless_safe_heat_sink_graph():
    catalog = json.loads((Path(__file__).parents[1] / "data/city_catalog.json").read_text())

    async def request_all():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await asyncio.gather(*[
                client.get("/api/v1/heat-sink-analysis", params={"cityId": city["id"]})
                for city in catalog["cities"]
                if city.get("bundled") and city_release_stage(city["id"]) == "bundled"
            ])

    for response in asyncio.run(request_all()):
        payload = response.json()
        total_cells = payload["summary"]["totalCells"]
        assert response.status_code == 200
        assert payload["available"] is True
        assert 2 <= total_cells <= MAX_INTERACTIVE_GRAPH_CELLS
        assert len(payload["cellsGeojson"]["features"]) == total_cells


def test_deployed_catalog_routes_return_cities_and_onboarding_contracts():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            cities_response = await client.get("/api/v1/cities")
            contract_response = await client.get("/api/v1/cities/boston/onboarding-contract")
            return cities_response, contract_response

    cities_response, contract_response = asyncio.run(request())
    assert cities_response.status_code == 200
    city_ids = {city["id"] for city in cities_response.json()["cities"]}
    assert {"boston", "new-york-city", "chicago"}.issubset(city_ids)
    assert contract_response.status_code == 200
    assert contract_response.json()["cityId"] == "boston"


def test_city_map_exposes_static_full_overlay_assets():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/cities/new-york-city/map")

    response = asyncio.run(request())
    assert response.status_code == 200
    assets = response.json()["overlayAssets"]
    assert assets["coolingAccessUrl"] == "/city-data/new-york-city/overlays/landsat_composite_2024/cooling_access.geojson"
    assert assets["cheegerUrl"] == "/city-data/new-york-city/overlays/landsat_composite_2024/cheeger_bottleneck.geojson"


def test_vercel_caches_static_city_overlay_assets():
    config = json.loads((Path(__file__).parents[1] / "vercel.json").read_text())
    city_data_header = next(item for item in config["headers"] if item["source"] == "/city-data/(.*)")
    cache_header = next(item for item in city_data_header["headers"] if item["key"] == "Cache-Control")
    assert cache_header["value"] == "public, max-age=31536000, immutable"


def test_vercel_includes_registered_city_thermal_arrays():
    config = json.loads((Path(__file__).parents[1] / "vercel.json").read_text())
    include_files = config["functions"]["api/main.py"]["includeFiles"]
    assert "data/cities/**/thermal/**/*.npy" in include_files
    assert "data/cities/**/metadata/*.json" in include_files


def test_boston_exposes_the_same_static_overlay_contract():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/cities/boston/map")

    response = asyncio.run(request())
    assert response.status_code == 200
    assets = response.json()["overlayAssets"]
    assert assets["coolingAccessUrl"] == "/city-data/boston/overlays/cooling_access.geojson"
    assert assets["cheegerUrl"] == "/city-data/boston/overlays/cheeger_bottleneck.geojson"
    assert assets["actionReadinessUrl"] == "/city-data/boston/overlays/generated/action_readiness.geojson"


def test_houston_promoted_map_exposes_observed_plus_modeled_contract():
    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/cities/houston/map")

    response = asyncio.run(request())
    assert response.status_code == 200
    payload = response.json()
    assert payload["thermalSources"]
    assert payload["thermalSources"][0]["truthStatus"] == "observed_plus_modeled"
    assert payload["thermalSources"][0]["observedCellCount"] == 2076
    assert payload["thermalSources"][0]["modeledCellCount"] == 13
    assert payload["thermalSources"][0]["validationRmseC"] == 0.5396740497699902
    assert payload["thermalSources"][0]["metadataPath"]
    assert payload["thermalSources"][0]["corridorGeojson"]["features"]

