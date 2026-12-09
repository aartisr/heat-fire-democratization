import json
from pathlib import Path

from core.thermal_acquisition_plan import validate_thermal_acquisition_plan


ROOT = Path(__file__).parents[1]


def _write_plan(repo: Path, payload: object) -> None:
    path = repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload), encoding="utf-8")


def _base_plan() -> dict[str, object]:
    return {
        "schemaVersion": 1,
        "cityId": "bengaluru",
        "status": "blocked_by_boundary",
        "truthStatus": "planned_not_observed",
        "outputsPromoted": False,
        "blockingReasons": ["Boundary is not ready."],
        "candidates": [{
            "id": "landsat",
            "role": "primary",
            "adapter": "landsat_c2_l2_st",
            "provider": "USGS",
            "product": "Landsat Collection 2 Level-2 Surface Temperature",
            "sourceUrl": "https://example.gov/landsat",
            "requiredAssets": ["ST_B10", "QA_PIXEL", "QA_RADSAT"],
            "sourceUnits": "kelvin",
            "targetUnits": "degrees Celsius",
            "qualityMaskRule": "Apply QA bits.",
            "outputsPromoted": False,
        }],
        "discoveryPolicy": {
            "dateWindow": None,
            "rankBy": "qa_valid_boundary_coverage_then_recency",
            "reportedCloudCoverIsSelectionProof": False,
            "autoPromoteScenes": False,
        },
        "sceneInventory": None,
    }


def test_bengaluru_thermal_plan_has_a_valid_non_promoted_processing_approval():
    report = validate_thermal_acquisition_plan(ROOT, "bengaluru")

    assert report["contractValid"] is True
    assert report["status"] == "processing_approved"
    assert report["acquisitionEligible"] is False
    assert report["candidateCount"] == 2


def test_plan_rejects_auto_promotion(tmp_path):
    payload = _base_plan()
    payload["discoveryPolicy"]["autoPromoteScenes"] = True
    _write_plan(tmp_path, payload)

    report = validate_thermal_acquisition_plan(tmp_path, "bengaluru")

    assert report["contractValid"] is False
    assert any("auto-promote" in error for error in report["errors"])


def test_plan_rejects_unregistered_adapter(tmp_path):
    payload = _base_plan()
    payload["candidates"][0]["adapter"] = "city_specific_magic"
    _write_plan(tmp_path, payload)

    report = validate_thermal_acquisition_plan(tmp_path, "bengaluru")

    assert report["contractValid"] is False
    assert any("not a registered" in error for error in report["errors"])


def test_plan_rejects_thermal_evidence_claims(tmp_path):
    payload = _base_plan()
    payload["outputsPromoted"] = True
    payload["truthStatus"] = "observed"
    _write_plan(tmp_path, payload)

    report = validate_thermal_acquisition_plan(tmp_path, "bengaluru")

    assert report["contractValid"] is False
    assert len(report["errors"]) >= 2


def test_inventory_state_requires_boundary_and_dates(tmp_path):
    payload = _base_plan()
    payload["status"] = "inventory_ready"
    payload["blockingReasons"] = []
    _write_plan(tmp_path, payload)

    report = validate_thermal_acquisition_plan(tmp_path, "bengaluru")

    assert report["contractValid"] is False
    assert any("promotion-eligible boundary" in error for error in report["errors"])
    assert any("ISO start and end dates" in error for error in report["errors"])
