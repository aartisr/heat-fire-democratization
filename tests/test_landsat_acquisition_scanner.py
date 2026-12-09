import json

import scripts.scan_landsat_acquisition_windows as scanner
from scripts.scan_landsat_acquisition_windows import scan


def test_acquisition_scanner_keeps_no_candidate_safe(tmp_path):
    inventory = tmp_path / "inventory.json"
    inventory.write_text(json.dumps({"type": "FeatureCollection", "features": [{"id": "x", "properties": {"eo:cloud_cover": 99}}]}))
    boundary = tmp_path / "boundary.json"
    boundary.write_text("{}")
    output = tmp_path / "scan.json"
    result = scan(inventory, boundary, max_cloud_cover=25, max_scenes=3, output=output)
    assert result["candidateCount"] == 0
    assert result["scannedCount"] == 0


def test_acquisition_scanner_ranks_boundary_qa_before_metadata_cloud(monkeypatch, tmp_path):
    inventory = tmp_path / "inventory.json"
    inventory.write_text(json.dumps({"type": "FeatureCollection", "features": [
        {"id": "low-cloud", "properties": {"eo:cloud_cover": 1}},
        {"id": "better-boundary", "properties": {"eo:cloud_cover": 10}},
    ]}))
    boundary = tmp_path / "boundary.json"
    boundary.write_text("{}")
    monkeypatch.setattr(scanner, "diagnose", lambda _inventory, scene_id, _boundary: {
        "sceneId": scene_id,
        "validFractionWithinBoundary": 0.9 if scene_id == "better-boundary" else 0.5,
        "acquiredAt": "2026-01-01T00:00:00Z",
    })
    result = scan(inventory, boundary, max_cloud_cover=25, max_scenes=3, output=tmp_path / "scan.json")
    assert [item["sceneId"] for item in result["scenes"]] == ["better-boundary", "low-cloud"]
    assert [item["qaRank"] for item in result["scenes"]] == [1, 2]
    assert result["rankingPolicy"] == "qa_valid_boundary_coverage_then_recency"
