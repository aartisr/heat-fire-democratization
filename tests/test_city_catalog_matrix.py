"""Data-driven coverage for every city and alias in the shared catalog."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx
import pytest

from api.main import app
from core.cities import city_release_stage, get_city_profile, is_bundled_city, normalize_city_key
from core.city_experience import resolve_city_experience
from core.city_maps import city_map_payload
from core.city_onboarding_contract import validate_city_onboarding
from core.city_jurisdiction import jurisdiction_contract
from core.city_source_research import validate_source_research


ROOT = Path(__file__).parents[1]
CATALOG = json.loads((ROOT / "data/city_catalog.json").read_text(encoding="utf-8"))
CITY_IDS = [record["id"] for record in CATALOG["cities"]]
ALIASES = [(alias, record["id"]) for record in CATALOG["cities"] for alias in record.get("aliases", [])]


@pytest.mark.parametrize("city_id", CITY_IDS)
def test_every_catalog_city_has_a_self_consistent_python_profile(city_id: str):
    profile = get_city_profile(city_id)
    assert profile.key == city_id
    assert profile.name
    assert profile.default_crs
    assert normalize_city_key(city_id) == city_id
    assert is_bundled_city(city_id) == (city_release_stage(city_id) == "bundled")


@pytest.mark.parametrize(("alias", "canonical"), ALIASES)
def test_every_catalog_alias_resolves_to_its_canonical_city(alias: str, canonical: str):
    assert normalize_city_key(alias) == canonical
    assert normalize_city_key(alias.replace("-", "_")) == canonical
    assert normalize_city_key(alias.replace("-", " ").title()) == canonical


def test_every_catalog_city_satisfies_the_single_release_contract():
    for city_id in CITY_IDS:
        report = validate_city_onboarding(ROOT, city_id)
        if is_bundled_city(city_id):
            assert report["status"] == "ready", f"{city_id} catalog promotion must pass onboarding"
            assert report["releaseStage"] == "bundled"
            assert report["candidateEvidence"] == []
            assert report["errors"] == []
        elif report["status"] == "ready":
            assert report["releaseStage"] == "validated_review"
            assert report["candidateEvidence"] or report["evidenceScope"] == "coverage_constrained_review"


def test_every_configured_jurisdiction_gate_is_generic_and_well_formed():
    configured = []
    for city_id in CITY_IDS:
        result = jurisdiction_contract(ROOT, city_id)
        if result is None:
            continue
        configured.append(city_id)
        assert result["status"] in {"ready", "missing"}
        assert result["errors"] == []
    assert "bengaluru" in configured


def test_bengaluru_source_research_is_valid_but_cannot_promote_evidence():
    report = validate_source_research(ROOT, "bengaluru")

    assert report["status"] == "research_in_progress"
    assert report["candidateCount"] == 6
    assert report["errors"] == []
    payload = json.loads((ROOT / "data/cities/bengaluru/metadata/source_research.json").read_text())
    assert payload["promotionAllowed"] is False
    assert not any(candidate["registrationEligible"] for candidate in payload["candidates"])


def test_source_research_contract_rejects_cross_city_and_implicit_promotion(tmp_path):
    ledger = tmp_path / "data/cities/bengaluru/metadata/source_research.json"
    ledger.parent.mkdir(parents=True)
    ledger.write_text(json.dumps({
        "schemaVersion": 1,
        "cityId": "boston",
        "promotionAllowed": True,
        "candidates": [],
    }))

    report = validate_source_research(tmp_path, "bengaluru")

    assert report["status"] == "blocked"
    assert any("cityId" in error for error in report["errors"])
    assert any("promotionAllowed" in error for error in report["errors"])


@pytest.mark.parametrize("city_id", CITY_IDS)
def test_every_city_map_has_a_truthful_neutral_or_bundled_state(city_id: str):
    payload = city_map_payload(city_id)
    experience = resolve_city_experience(city_id)
    assert payload["cityId"] == city_id
    assert payload["cityName"] == get_city_profile(city_id).name
    assert payload["truthMode"]["headline"]
    assert payload["layerProvenance"]
    if experience.spectral_bundle is None:
        if payload["truthMode"]["interpretationStatus"] == "derived_candidate":
            # Review candidates are a distinct runtime state: they may expose
            # bounded, component-scoped layers without becoming a promoted
            # spectral bundle or a citywide claim.
            assert payload["heatZones"]
            assert payload["accessZones"]
            assert payload["heatGeojson"] is not None
            assert payload["accessGeojson"] is not None
            assert "not yet citywide rankings" in payload["truthMode"]["caution"]
        else:
            assert payload["heatZones"] == []
            assert payload["accessZones"] == []
            assert payload["heatGeojson"] is None
            assert payload["accessGeojson"] is None
            # A city may have registered observed evidence before its spectral
            # triad is approved. That state is evidence-only, not bundled study.
            if payload["thermalSources"]:
                assert payload["truthMode"]["interpretationStatus"] == "observed"
            else:
                assert payload["truthMode"]["interpretationStatus"] in {"illustrative", "observed"}
    else:
        assert payload["boundaryGeojson"]["features"]
        assert payload["heatGeojson"]["features"]
        assert payload["accessGeojson"]["features"]


def test_all_city_api_heat_sink_requests_preserve_city_identity():
    async def request_all():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return [
                (city_id, await client.get("/api/v1/heat-sink-analysis", params={"cityId": city_id}))
                for city_id in CITY_IDS
            ]

    for city_id, response in asyncio.run(request_all()):
        assert response.status_code == 200
        assert response.json()["cityId"] == city_id


def test_nyc_exposes_registered_composite_and_spectral_layers():
    payload = city_map_payload("new-york-city")
    assert payload["thermalSources"]
    assert payload["thermalSources"][0]["truthStatus"] == "observed_derived_composite"
    assert payload["heatZones"]
    assert payload["accessZones"]
    assert payload["truthMode"]["interpretationStatus"] == "derived"


def test_all_city_onboarding_contracts_are_machine_readable():
    async def request_all():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return [
                (city_id, await client.get(f"/api/v1/cities/{city_id}/onboarding-contract"))
                for city_id in CITY_IDS
            ]

    for city_id, response in asyncio.run(request_all()):
        assert response.status_code == 200
        payload = response.json()
        assert payload["cityId"] == city_id
        assert payload["status"] in {"ready", "upload_first", "blocked"}
        assert isinstance(payload["checks"], list)
        assert isinstance(payload["capabilities"], dict)


def test_bengaluru_api_keeps_unverified_baseline_unavailable():
    async def request_catalog():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            return await client.get("/api/v1/cities")

    response = asyncio.run(request_catalog())
    assert response.status_code == 200
    bengaluru = next(city for city in response.json()["cities"] if city["id"] == "bengaluru")
    assert bengaluru["baselineTempC"] is None
    assert bengaluru["bundled"] is False
    assert bengaluru["releaseStage"] == "thermal_only"
