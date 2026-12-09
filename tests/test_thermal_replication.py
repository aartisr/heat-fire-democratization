import json
from pathlib import Path

from core.thermal_replication import validate_thermal_replication_plan


ROOT = Path(__file__).parents[1]


def test_bengaluru_replication_plan_is_valid_and_non_promoted():
    report = validate_thermal_replication_plan(ROOT, "bangalore")
    assert report["processingEligible"] is True
    assert report["outputsPromoted"] is False
    assert report["validationType"] == "same_sensor_temporal_replication"
    plan = json.loads((ROOT / "data/cities/bengaluru/metadata/thermal_replication_plan.json").read_text())
    assert plan["selectedCandidate"]["independentSensor"] is False


def test_replication_validator_fails_closed_when_qa_hash_drifts(tmp_path):
    city_root = tmp_path / "data/cities/bengaluru"
    (city_root / "metadata").mkdir(parents=True)
    (city_root / "thermal/qa").mkdir(parents=True)
    source = ROOT / "data/cities/bengaluru"
    for relative in (
        "metadata/thermal_replication_plan.json",
        "metadata/thermal_promotion.json",
        "thermal/qa/landsat_boundary_qa.json",
    ):
        target = city_root / relative
        target.write_bytes((source / relative).read_bytes())
    promotion = json.loads((city_root / "metadata/thermal_promotion.json").read_text())
    candidate = ROOT / promotion["candidateMetadata"]
    candidate_target = tmp_path / promotion["candidateMetadata"]
    candidate_target.parent.mkdir(parents=True, exist_ok=True)
    candidate_target.write_bytes(candidate.read_bytes())
    qa_path = city_root / "thermal/qa/landsat_boundary_qa.json"
    qa_path.write_text(qa_path.read_text() + " ")
    report = validate_thermal_replication_plan(tmp_path, "bengaluru")
    assert report["processingEligible"] is False
    assert any("checksum" in error.lower() for error in report["errors"])
