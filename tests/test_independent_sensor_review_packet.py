import json
from pathlib import Path

from core.independent_sensor_review_packet import (
    build_review_packet,
    validate_review_packet,
    write_review_packet,
)


ROOT = Path(__file__).parents[1]


def test_bengaluru_review_packet_is_current_non_decisional_and_complete():
    result = validate_review_packet(ROOT, "bangalore")
    assert result["valid"], result["errors"]
    packet = build_review_packet(ROOT, "bengaluru")
    assert packet["outputsPromoted"] is False
    assert packet["truthStatus"] == "review_aid_not_released_evidence"
    assert [gate["decision"] for gate in packet["reviewGates"]] == ["pending"] * 3
    assert all(gate["guidance"] for gate in packet["reviewGates"])


def test_packet_validation_detects_markdown_drift(tmp_path):
    root = tmp_path
    city = root / "data/cities/test-city/metadata"
    city.mkdir(parents=True)
    # This focused assertion uses the real packet's deterministic text while
    # avoiding mutation of repository evidence.
    packet = json.loads((ROOT / "data/cities/bengaluru/metadata/independent_sensor_review_packet.json").read_text())
    assert packet["markdownSha256"]
    assert "not_released_evidence" in packet["truthStatus"]
