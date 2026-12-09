import json
from pathlib import Path

import core.thermal_candidate_review as thermal_review
from core.thermal_candidate_review import REVIEW_GATES, build_thermal_candidate_review, finalize_thermal_candidate_review, record_thermal_candidate_review, validate_thermal_candidate_review


ROOT = Path(__file__).parents[1]
CANDIDATE = ROOT / "data/cities/bengaluru/thermal/candidates/landsat-2026-04-01/lc08_l2sp_144051_20260401_02_t1_metadata.json"


def test_review_dossier_preserves_non_promotion_and_evidence_chain(tmp_path):
    dossier = build_thermal_candidate_review(ROOT, "bangalore", CANDIDATE)
    assert dossier["status"] == "review_required"
    assert dossier["outputsPromoted"] is False
    assert dossier["promotionEligible"] is False
    assert [gate["id"] for gate in dossier["reviewGates"]] == list(REVIEW_GATES)
    assert all(gate["decision"] == "pending" for gate in dossier["reviewGates"])
    path = tmp_path / "review.json"
    path.write_text(json.dumps(dossier))
    assert validate_thermal_candidate_review(ROOT, "bengaluru", path)["valid"] is True


def test_review_dossier_fails_closed_after_candidate_hash_drift(tmp_path):
    dossier = build_thermal_candidate_review(ROOT, "bengaluru", CANDIDATE)
    dossier["candidateSha256"] = "0" * 64
    path = tmp_path / "review.json"
    path.write_text(json.dumps(dossier))
    result = validate_thermal_candidate_review(ROOT, "bengaluru", path)
    assert result["valid"] is False
    assert result["promotionEligible"] is False


def test_review_decisions_are_one_way_and_finalization_is_separate(tmp_path, monkeypatch):
    dossier = build_thermal_candidate_review(ROOT, "bengaluru", CANDIDATE)
    path = tmp_path / "thermal_candidate_review.json"
    path.write_text(json.dumps(dossier))
    monkeypatch.setattr(thermal_review, "_dossier_path", lambda _root, _city: path)
    for review_type in REVIEW_GATES:
        result = record_thermal_candidate_review(
            ROOT, "bengaluru", review_type=review_type, decision="approved",
            reviewer="test-reviewer", reviewed_at="2026-12-08", evidence=f"Evidence for {review_type}",
        )
        assert result["valid"] is True
        assert result["promotionEligible"] is False
    finalized = finalize_thermal_candidate_review(ROOT, "bengaluru")
    assert finalized["promotionEligible"] is True
    payload = json.loads(path.read_text())
    assert payload["status"] == "approved"
    assert payload["promotionEligible"] is True
