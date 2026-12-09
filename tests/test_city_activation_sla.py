from core.city_activation_sla import build_city_activation_sla


def test_boundary_workspace_can_activate_without_claiming_scientific_release():
    result = build_city_activation_sla(
        profile_ready=True,
        jurisdiction_ready=True,
        boundary_ready=True,
        thermal_ready=False,
        full_study_ready=False,
    )
    assert result["achieved"] is True
    assert result["status"] == "activated"
    assert result["targetMinutes"] == 30
    assert result["milestones"][2]["status"] == "background"
    assert result["milestones"][3]["status"] == "review_required"


def test_missing_boundary_blocks_activation_but_not_workspace_identity():
    result = build_city_activation_sla(
        profile_ready=True,
        jurisdiction_ready=True,
        boundary_ready=False,
        thermal_ready=False,
        full_study_ready=False,
    )
    assert result["achieved"] is False
    assert result["milestones"][0]["status"] == "ready"
    assert result["milestones"][1]["status"] == "waiting"
