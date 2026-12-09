import json

import pytest

from core.city_jurisdiction import jurisdiction_contract
from core.jurisdiction_selection import select_city_jurisdiction


def _selection_required(repo):
    path = repo / "data/cities/bengaluru/metadata/jurisdiction_decision.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({
        "schemaVersion": 1, "cityId": "bengaluru", "status": "selection_required",
        "selectedJurisdiction": None,
    }), encoding="utf-8")


def _select(repo):
    return select_city_jurisdiction(
        repo, "bangalore", jurisdiction_id="greater-bengaluru-area",
        authority="Greater Bengaluru Authority",
        notification_or_dataset_version="Notification 2025",
        effective_date="2025-05-15", source_url="https://example.gov/notification",
        reuse_terms="Public record; reuse terms reviewed", source_crs="EPSG:4326",
        decision_notes="Selected current Greater Bengaluru Area; excluded district and metro scopes.",
    )


def test_catalog_option_selection_is_ready_and_preserves_evidence(tmp_path):
    _selection_required(tmp_path)

    result = _select(tmp_path)

    assert result["selectedJurisdiction"]["id"] == "greater-bengaluru-area"
    assert result["notificationOrDatasetVersion"] == "Notification 2025"
    assert jurisdiction_contract(tmp_path, "bengaluru")["status"] == "ready"


def test_selection_refuses_to_overwrite_final_choice(tmp_path):
    _selection_required(tmp_path)
    _select(tmp_path)
    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        _select(tmp_path)


def test_selection_rejects_unconfigured_scope(tmp_path):
    _selection_required(tmp_path)
    with pytest.raises(ValueError, match="configured"):
        select_city_jurisdiction(
            tmp_path, "bengaluru", jurisdiction_id="bengaluru-urban-district",
            authority="Authority", notification_or_dataset_version="v1",
            effective_date="2025-05-15", source_url="https://example.gov/source",
            reuse_terms="Public", source_crs="EPSG:4326", decision_notes="Wrong scope",
        )
