from __future__ import annotations

import hashlib
import json
from pathlib import Path

from core.ecostress_acquisition import validate_download_manifest, validate_ecostress_selection


ROOT = Path(__file__).parents[1]


def test_bengaluru_selection_is_catalog_bound_and_separates_overpasses():
    selection = ROOT / "data/cities/bengaluru/metadata/ecostress_acquisition_selection.json"
    result = validate_ecostress_selection(ROOT, "bengaluru", selection)
    assert result["contractValid"], result["errors"]
    assert result["granuleCount"] == 4
    assert len(result["overpasses"]) == 2
    assert all(len(group["granuleIds"]) == 2 for group in result["overpasses"])
    assert result["overpasses"][0]["capturedAt"] != result["overpasses"][1]["capturedAt"]


def test_selection_fails_closed_for_cross_time_granule(tmp_path: Path):
    source = ROOT / "data/cities/bengaluru/metadata/ecostress_acquisition_selection.json"
    payload = json.loads(source.read_text(encoding="utf-8"))
    payload["selectedOverpasses"][0]["capturedAt"] = "2000-01-01T00:00:00Z"
    candidate = tmp_path / "selection.json"
    candidate.write_text(json.dumps(payload), encoding="utf-8")
    result = validate_ecostress_selection(ROOT, "bengaluru", candidate)
    assert not result["contractValid"]
    assert any("does not belong to overpass" in error for error in result["errors"])


def test_download_manifest_rejects_multiple_observation_times(tmp_path: Path):
    asset = tmp_path / "asset.tif"
    asset.write_bytes(b"test")
    digest = hashlib.sha256(asset.read_bytes()).hexdigest()
    manifest = {
        "schemaVersion": 2,
        "cityId": "bengaluru",
        "granules": [
            {"timeStart": "2026-03-27T06:20:07.846Z", "files": [{"path": str(asset), "sha256": digest}]},
            {"timeStart": "2026-04-07T12:26:24.222Z", "files": [{"path": str(asset), "sha256": digest}]},
        ],
    }
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    result = validate_download_manifest(path, city_id="bengaluru")
    assert not result["contractValid"]
    assert any("exactly one observation time" in error for error in result["errors"])


def test_download_manifest_accepts_one_complete_checksum_bound_overpass(tmp_path: Path):
    records = []
    for kind in ("lst", "qc", "cloud", "water"):
        asset = tmp_path / f"granule_{kind}.tif"
        asset.write_bytes(kind.encode("ascii"))
        records.append({
            "kind": kind,
            "path": str(asset),
            "sha256": hashlib.sha256(asset.read_bytes()).hexdigest(),
        })
    manifest = {
        "schemaVersion": 2,
        "cityId": "bengaluru",
        "providerAdapter": "ecostress_l2t_lste_v002",
        "tokenStored": False,
        "outputsPromoted": False,
        "granules": [{
            "timeStart": "2026-03-27T06:20:07.846Z",
            "files": records,
        }],
    }
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(manifest), encoding="utf-8")
    result = validate_download_manifest(path, city_id="bengaluru")
    assert result["contractValid"], result["errors"]
    assert result["capturedAt"] == "2026-03-27T06:20:07.846Z"
