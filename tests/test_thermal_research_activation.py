import json

import pytest

from core.boundary_registration import register_approved_boundary
from core.thermal_research_activation import activate_thermal_research


def _write_plan(repo, plan):
    path = repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")


def test_activation_requires_and_records_reviewed_window(approved_boundary_repo, base_thermal_plan):
    repo = approved_boundary_repo
    register_approved_boundary(
        repo, "bengaluru", registered_at="2026-12-08", registered_by="boundary-reviewer",
    )
    _write_plan(repo, base_thermal_plan)

    result = activate_thermal_research(
        repo, "bangalore", start="2026-03-01", end="2026-05-31",
        reviewer="climate-reviewer", reviewed_at="2026-12-08",
        evidence="Local seasonal window reviewed against cited climate evidence.",
    )

    assert result["status"] == "research"
    assert result["acquisitionEligible"] is True
    saved = json.loads((repo / "data/cities/bengaluru/metadata/thermal_acquisition_plan.json").read_text())
    assert saved["discoveryPolicy"]["dateWindowReview"]["decision"] == "approved"


def test_activation_fails_closed_without_approved_boundary(tmp_path, base_thermal_plan):
    _write_plan(tmp_path, base_thermal_plan)
    with pytest.raises(ValueError, match="promotion-eligible boundary"):
        activate_thermal_research(
            tmp_path, "bengaluru", start="2026-03-01", end="2026-05-31",
            reviewer="reviewer", reviewed_at="2026-12-08", evidence="Evidence",
        )
