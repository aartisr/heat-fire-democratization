from pathlib import Path

import pytest

import core.city_experience as city_experience
from core.city_onboarding_contract import validate_city_onboarding
from core.city_maps import city_map_payload


ROOT = Path(__file__).parents[1]


def test_boston_is_full_study_ready():
    report = validate_city_onboarding(ROOT, "boston")
    assert report["status"] == "ready"
    assert report["ready"] is True
    assert report["capabilities"] == {"catalog": True, "boundary": True, "spectral": True, "actionReadiness": True, "thermal": True}
    assert report["errors"] == []


def test_new_york_is_fully_integrated_with_explicit_coverage_exception():
    report = validate_city_onboarding(ROOT, "nyc")
    assert report["cityId"] == "new-york-city"
    assert report["status"] == "ready"
    assert report["ready"] is True
    assert report["errors"] == []
    assert report["capabilities"] == {"catalog": True, "boundary": True, "spectral": True, "actionReadiness": True, "thermal": True}
    assert report["nextSteps"] == []


def test_unknown_city_is_also_upload_first_and_never_inherits_boston():
    report = validate_city_onboarding(ROOT, "fictional-city")
    assert report["cityId"] == "fictional-city"
    assert report["status"] == "upload_first"
    assert report["capabilities"]["spectral"] is False
    assert report["capabilities"]["thermal"] is False


def test_bengaluru_exposes_thermal_only_without_claiming_full_study_readiness():
    report = validate_city_onboarding(ROOT, "bangalore")
    assert report["cityId"] == "bengaluru"
    assert report["cityName"] == "Bengaluru"
    assert report["status"] == "upload_first"
    assert report["releaseStage"] == "thermal_only"
    assert report["evidenceScope"] == "thermal_only"
    assert report["readinessLabel"] == "Thermal evidence available"
    assert report["activationSla"]["achieved"] is True
    assert report["activationSla"]["targetMinutes"] == 30
    assert report["activationSla"]["milestones"][3]["status"] == "review_required"
    assert report["bundled"] is False
    assert report["capabilities"] == {
        "catalog": True,
        "boundary": True,
        "spectral": False,
        "actionReadiness": False,
        "thermal": True,
    }
    assert report["errors"] == []
    scope_check = next(check for check in report["checks"] if check["id"] == "jurisdiction-scope")
    assert scope_check == {
        "id": "jurisdiction-scope",
        "status": "ready",
        "detail": "Study scope is explicitly set to Greater Bengaluru Area.",
    }
    checks = {check["id"]: check for check in report["checks"]}
    assert checks["boundary-promotion"]["status"] == "ready"
    assert checks["thermal-acquisition-plan"]["status"] == "review_required"
    assert report["onboardingGates"] == {
        "boundaryPromotion": True,
        "boundaryPromotionStatus": "approved",
        "thermalAcquisition": False,
        "thermalAcquisitionStatus": "processing_approved",
        "independentSensorSelection": True,
        "independentSensorComparison": True,
        "independentSensorReview": False,
        "independentSensorReviewStatus": "review_required",
        "independentSensorReviewPacket": True,
        "scopedSpectralPreflight": True,
        "scopedSpectralPreflightStatus": "blocked_preconditions",
    }
    assert checks["independent-sensor-selection"]["status"] == "prepared"
    assert checks["independent-sensor-comparison"]["status"] == "review_required"
    assert checks["independent-sensor-review"]["status"] == "review_required"
    assert checks["independent-sensor-review-packet"]["status"] == "ready"
    assert checks["scoped-spectral-preflight"]["status"] == "prepared"
    assert report["candidateEvidence"] == []

    payload = city_map_payload("bengaluru-india")
    assert payload["cityId"] == "bengaluru"
    assert payload["boundaryGeojson"] is not None
    assert payload["heatGeojson"] is None
    assert payload["accessGeojson"] is None
    assert len(payload["thermalSources"]) == 1
    assert payload["thermalSources"][0]["truthStatus"] == "observed"
    assert payload["thermalSources"][0]["citywide"] is False


def test_generic_runtime_jurisdiction_selection_satisfies_only_its_own_gate():
    report = validate_city_onboarding(ROOT, "bengaluru", {
        "jurisdictionId": "bengaluru-east",
        "jurisdictionType": "city_corporation",
    })
    scope_check = next(check for check in report["checks"] if check["id"] == "jurisdiction-scope")
    assert scope_check == {
        "id": "jurisdiction-scope",
        "status": "ready",
        "detail": "Study scope is explicitly set to Bengaluru East City Corporation.",
    }
    assert report["status"] == "upload_first"
    assert report["capabilities"]["boundary"] is False
    assert report["capabilities"]["thermal"] is False


def test_houston_promotes_citywide_surface_with_explicit_modeled_exception():
    report = validate_city_onboarding(ROOT, "houston")
    assert report["cityId"] == "houston"
    assert report["status"] == "ready"
    assert report["ready"] is True
    assert report["bundled"] is True
    assert report["capabilities"] == {
        "catalog": True,
        "boundary": True,
        "spectral": True,
        "actionReadiness": True,
        "thermal": True,
    }
    assert report["errors"] == []
    assert report["candidateEvidence"] == []

    map_payload = city_map_payload("houston")
    assert map_payload["cityId"] == "houston"
    assert map_payload["boundaryGeojson"]["features"]
    assert map_payload["heatZones"]
    assert map_payload["accessZones"]
    assert map_payload["heatGeojson"]["features"]
    assert map_payload["accessGeojson"]["features"]
    assert map_payload["actionReadinessGeojson"]["features"]
    assert map_payload["fiedlerPartitionGeojson"]["features"]
    assert len(map_payload["thermalSources"]) == 1
    assert map_payload["thermalSources"][0]["truthStatus"] == "observed_plus_modeled"
    assert map_payload["thermalSources"][0]["corridorGeojson"]["features"]
    assert map_payload["truthMode"]["interpretationStatus"] == "derived"


def test_houston_boundary_provenance_records_the_full_purpose_source_filter():
    provenance = __import__("json").loads((ROOT / "data/cities/houston/metadata/boundary_provenance.json").read_text())
    assert "SERVICE_TY%3D%27FULL%27" in provenance["sourceApiUrl"]
    assert provenance["truthStatus"] == "observed"
    assert provenance["sha256"] == "132c4786ff72ebef1cb0c541d7ed67973c92c597a258899282145c3e9a6eedaa"


def test_houston_promoted_thermal_metadata_exposes_modeled_exception():
    report = validate_city_onboarding(ROOT, "houston")
    assert report["capabilities"]["thermal"] is True
    thermal_check = next(check for check in report["checks"] if check["id"] == "thermal-metadata")
    assert thermal_check["status"] == "ready"


def test_los_angeles_is_fully_integrated_with_documented_limitations():
    report = validate_city_onboarding(ROOT, "los-angeles")
    assert report["status"] == "ready"
    assert report["ready"] is True
    assert report["bundled"] is True
    assert report["capabilities"]["boundary"] is True
    assert report["capabilities"]["spectral"] is True
    assert report["capabilities"]["thermal"] is True
    boundary_check = next(check for check in report["checks"] if check["id"] == "boundary")
    assert boundary_check["status"] == "ready"
    assert "data/cities/los-angeles/boundary/municipal_boundary.geojson" in boundary_check["detail"]
    assert report["candidateEvidence"] == []


def test_los_angeles_map_uses_thermal_source_manifest_not_scene_inventory():
    payload = city_map_payload("los-angeles")
    assert payload["boundaryGeojson"] is not None
    assert len(payload["thermalSources"]) == 1
    assert payload["thermalSources"][0]["id"] == "landsat-summer-2024-median-composite"
    assert "does not yet have a local GeoJSON analysis bundle" not in payload["narrative"]


def test_los_angeles_promoted_map_integrates_all_layers_with_scope_exception():
    payload = city_map_payload("los-angeles")
    assert len(payload["thermalSources"]) == 1
    assert payload["fullHeatZoneCount"] == 8
    assert payload["fullAccessZoneCount"] == 13548
    assert payload["heatGeojson"]["features"]
    assert payload["accessGeojson"]["features"]
    assert payload["actionReadinessGeojson"]["features"]
    assert payload["fiedlerPartitionGeojson"]["features"]
    assert payload["fullFiedlerPartitionCount"] == 13548
    assert payload["overlayAssets"]["coolingAccessUrl"].endswith("cooling_candidate.geojson")
    assert payload["overlayAssets"]["cheegerUrl"].endswith("cheeger_candidate.geojson")
    assert payload["overlayAssets"]["actionReadinessUrl"].endswith("action_readiness_candidate.geojson")
    assert payload["truthMode"]["interpretationStatus"] == "derived"
    assert "coverage-constrained" in payload["truthMode"]["headline"]
    assert "graph metrics component-wise" in payload["truthMode"]["caution"]


def test_los_angeles_cheeger_provenance_distinguishes_fiedler_side_from_boundary_cells():
    metadata = __import__("json").loads((ROOT / "data/cities/los-angeles/overlays/landsat_summer_2024_componentwise_candidate/overlay_candidate_metadata.json").read_text())
    components = metadata["spectralComponents"]
    assert sum(component["cheegerBoundaryCellCount"] for component in components) == 8
    assert components[0]["fiedlerSetSize"] == components[0]["fiedlerCutSize"] == 12800
    assert components[0]["cheegerCutEdgeCount"] == 3
    assert all(component["cheegerBoundaryCellCount"] > 0 for component in components)


@pytest.mark.parametrize("city_id", ("boston", "new-york-city", "chicago", "los-angeles"))
def test_every_city_with_thermal_registration_resolves_the_source_manifest(city_id: str):
    experience = city_experience.resolve_city_experience(city_id)
    assert experience.thermal_metadata_artifact_id is not None
    thermal_path = city_experience.artifact_path(ROOT, experience.thermal_metadata_artifact_id)
    assert thermal_path is not None
    assert thermal_path.name == "thermal_sources.json"
    assert thermal_path.parent.name == "metadata"


def test_thermal_manifest_selection_is_order_independent(monkeypatch):
    original = city_experience.CITY_ARTIFACTS["los-angeles"]
    monkeypatch.setitem(city_experience.CITY_ARTIFACTS, "los-angeles", tuple(reversed(original)))
    experience = city_experience.resolve_city_experience("los-angeles")
    thermal_path = city_experience.artifact_path(ROOT, experience.thermal_metadata_artifact_id or "")
    assert thermal_path is not None
    assert thermal_path.as_posix().endswith("data/cities/los-angeles/metadata/thermal_sources.json")


@pytest.mark.parametrize("city_id", ("boston", "new-york-city", "chicago", "los-angeles"))
def test_registered_boundary_and_thermal_cities_never_use_generic_placeholder(city_id: str):
    payload = city_map_payload(city_id)
    assert payload["boundaryGeojson"] is not None
    assert payload["thermalSources"]
    assert "does not yet have a local GeoJSON analysis bundle" not in payload["narrative"]
