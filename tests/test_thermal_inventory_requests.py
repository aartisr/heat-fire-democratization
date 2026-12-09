import json

import pytest

from core.boundary_registration import register_approved_boundary
from core.thermal_inventory_requests import build_thermal_inventory_requests


def _write_json(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def test_inventory_requests_are_boundary_bound_and_provider_specific(approved_boundary_repo, base_thermal_plan):
    repo = approved_boundary_repo
    register_approved_boundary(
        repo, "bengaluru", registered_at="2026-12-08", registered_by="reviewer",
    )
    plan = base_thermal_plan
    plan["status"] = "research"
    plan["blockingReasons"] = []
    plan["discoveryPolicy"]["dateWindow"] = {"start": "2026-03-01", "end": "2026-05-31"}
    plan["discoveryPolicy"]["dateWindowReview"] = {
        "decision": "approved", "reviewer": "climate-reviewer",
        "reviewedAt": "2026-12-08", "evidence": "Reviewed local comparison window.",
    }
    plan["candidates"].append({
        "id": "ecostress", "role": "secondary", "adapter": "ecostress_l2t_lste_v002",
        "provider": "NASA", "product": "ECO_L2T_LSTE.002",
        "sourceUrl": "https://example.gov/ecostress",
        "requiredAssets": ["LST", "QC", "cloud", "water"],
        "sourceUnits": "kelvin", "targetUnits": "degrees Celsius",
        "qualityMaskRule": "Apply QC, cloud, and water masks.", "outputsPromoted": False,
    })
    _write_json(repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json", plan)

    result = build_thermal_inventory_requests(repo, "bangalore")

    assert result["outputsPromoted"] is False
    assert len(result["boundarySha256"]) == 64
    assert result["dateWindow"] == {"start": "2026-03-01", "end": "2026-05-31"}
    by_adapter = {item["adapter"]: item["request"] for item in result["requests"]}
    assert by_adapter["landsat_c2_l2_st"]["method"] == "POST"
    assert by_adapter["landsat_c2_l2_st"]["body"]["bbox"] == pytest.approx([77.5, 12.9, 77.51, 12.91])
    assert by_adapter["ecostress_l2t_lste_v002"]["query"]["version"] == "002"


def test_bengaluru_requests_are_boundary_bound_after_review():
    from pathlib import Path
    root = Path(__file__).parents[1]
    result = build_thermal_inventory_requests(root, "bengaluru")

    assert result["cityId"] == "bengaluru"
    assert result["outputsPromoted"] is False
    assert result["dateWindow"] == {"start": "2026-03-01", "end": "2026-05-31"}
