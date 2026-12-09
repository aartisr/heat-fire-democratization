import json

import pytest

from core.boundary_registration import register_approved_boundary
from core.thermal_acquisition_plan import validate_thermal_acquisition_plan
from core.thermal_inventory_capture import register_thermal_inventory
from core.thermal_inventory_requests import inventory_request_bytes


def test_inventory_capture_is_checksum_bound_and_advances_plan(approved_boundary_repo, base_thermal_plan):
    repo = approved_boundary_repo
    register_approved_boundary(repo, "bengaluru", registered_at="2026-12-08", registered_by="reviewer")
    plan = base_thermal_plan
    plan["status"] = "research"
    plan["blockingReasons"] = []
    plan["discoveryPolicy"]["dateWindow"] = {"start": "2026-03-01", "end": "2026-05-31"}
    plan["discoveryPolicy"]["dateWindowReview"] = {
        "decision": "approved", "reviewer": "reviewer", "reviewedAt": "2026-12-08", "evidence": "Local review",
    }
    plan_path = repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json"
    plan_path.write_text(json.dumps(plan), encoding="utf-8")
    requests_path = repo / "data/cities/bengaluru/thermal/inventory_requests.json"
    requests_path.parent.mkdir(parents=True)
    requests_path.write_bytes(inventory_request_bytes(repo, "bengaluru"))

    result = register_thermal_inventory(
        repo, "bangalore", fetched_at="2026-12-08",
        responses={"landsat": json.dumps({"features": []}).encode()},
    )

    assert result["validation"]["status"] == "inventory_ready"
    assert result["inventory"]["outputsPromoted"] is False
    assert len(result["inventory"]["providers"][0]["responseSha256"]) == 64

    response_path = repo / result["inventory"]["providers"][0]["response"]
    response_path.write_bytes(b'{"features":[{"id":"tampered"}]}')
    validation = validate_thermal_acquisition_plan(repo, "bengaluru")
    assert validation["contractValid"] is False
    assert any("does not match its file" in error for error in validation["errors"])


def test_inventory_capture_requires_exact_candidate_set(approved_boundary_repo, base_thermal_plan):
    repo = approved_boundary_repo
    register_approved_boundary(repo, "bengaluru", registered_at="2026-12-08", registered_by="reviewer")
    plan = base_thermal_plan
    plan["status"] = "research"
    plan["blockingReasons"] = []
    plan["discoveryPolicy"]["dateWindow"] = {"start": "2026-03-01", "end": "2026-05-31"}
    plan["discoveryPolicy"]["dateWindowReview"] = {
        "decision": "approved", "reviewer": "reviewer", "reviewedAt": "2026-12-08", "evidence": "Local review",
    }
    plan_path = repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json"
    plan_path.write_text(json.dumps(plan), encoding="utf-8")
    requests_path = repo / "data/cities/bengaluru/thermal/inventory_requests.json"
    requests_path.parent.mkdir(parents=True)
    requests_path.write_bytes(inventory_request_bytes(repo, "bengaluru"))

    with pytest.raises(ValueError, match="exactly match"):
        register_thermal_inventory(repo, "bengaluru", fetched_at="2026-12-08", responses={})
