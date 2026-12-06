import json

from scripts.scan_landsat_acquisition_windows import scan


def test_acquisition_scanner_keeps_no_candidate_safe(tmp_path):
    inventory = tmp_path / "inventory.json"
    inventory.write_text(json.dumps({"features": [{"id": "x", "properties": {"eo:cloud_cover": 99}}]}))
    output = tmp_path / "scan.json"
    result = scan(inventory, tmp_path / "boundary.json", max_cloud_cover=25, max_scenes=3, output=output)
    assert result["candidateCount"] == 0
    assert result["scannedCount"] == 0
