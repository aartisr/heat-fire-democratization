import json
from pathlib import Path

from core.boundary_review_evidence import validate_boundary_review_evidence


ROOT = Path(__file__).parents[1]
REPORT = ROOT / "data/cities/bengaluru/metadata/boundary_review_evidence.json"


def test_bengaluru_review_dossier_is_recomputable_and_non_decisional():
    payload = json.loads(REPORT.read_text(encoding="utf-8"))

    assert payload["promotionAllowed"] is False
    assert payload["reviewDecisionScope"] == "snapshot_at_generation"
    assert set(payload["reviewDecisions"].values()) == {"pending"}
    assert validate_boundary_review_evidence(ROOT, "bengaluru", REPORT)["valid"] is True


def test_review_dossier_remains_valid_after_live_decisions_change(tmp_path):
    source_root = ROOT / "data/cities/bengaluru"
    city_root = tmp_path / "data/cities/bengaluru"
    import shutil

    shutil.copytree(source_root, city_root)
    promotion_path = city_root / "metadata/boundary_promotion.json"
    promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    promotion["reviews"][0].update({
        "decision": "approved",
        "reviewer": "project-owner",
        "reviewedAt": "2026-12-08",
        "evidence": "Approved against the checksum-bound dossier.",
    })
    promotion_path.write_text(json.dumps(promotion), encoding="utf-8")

    report = city_root / "metadata/boundary_review_evidence.json"
    assert validate_boundary_review_evidence(tmp_path, "bengaluru", report)["valid"] is True


def test_review_dossier_remains_valid_after_promotion_is_approved(tmp_path):
    source_root = ROOT / "data/cities/bengaluru"
    city_root = tmp_path / "data/cities/bengaluru"
    import shutil

    shutil.copytree(source_root, city_root)
    promotion_path = city_root / "metadata/boundary_promotion.json"
    promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    promotion["status"] = "approved"
    for review in promotion["reviews"]:
        review.update({
            "decision": "approved",
            "reviewer": "project-owner",
            "reviewedAt": "2026-12-08",
            "evidence": "Approved against the checksum-bound dossier.",
        })
    promotion_path.write_text(json.dumps(promotion), encoding="utf-8")

    report = city_root / "metadata/boundary_review_evidence.json"
    assert validate_boundary_review_evidence(tmp_path, "bengaluru", report)["valid"] is True


def test_review_dossier_tampering_is_detected(tmp_path):
    payload = json.loads(REPORT.read_text(encoding="utf-8"))
    payload["geometryQa"]["metrics"]["intersectionOverUnion"] = 1.0
    tampered = tmp_path / "tampered.json"
    tampered.write_text(json.dumps(payload), encoding="utf-8")

    result = validate_boundary_review_evidence(ROOT, "bengaluru", tampered)

    assert result["valid"] is False
    assert any("deterministic recomputation" in error for error in result["errors"])
