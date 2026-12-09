import json

import pytest

import core.boundary_review_decisions as review_decisions
from core.boundary_review_decisions import finalize_boundary_promotion, record_boundary_review
from core.boundary_promotion import validate_boundary_promotion


def _make_pending(repo):
    path = repo / "data/cities/bengaluru/metadata/boundary_promotion.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    payload["status"] = "review_required"
    payload["reviews"] = [
        {"type": review["type"], "decision": "pending", "reviewer": "unassigned"}
        for review in payload["reviews"]
    ]
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def _decide(repo, review_type, decision="approved"):
    return record_boundary_review(
        repo, "bengaluru", review_type=review_type, decision=decision,
        reviewer=f"{review_type}-reviewer", reviewed_at="2026-12-08",
        evidence=f"Reviewed {review_type} evidence.",
    )


def test_reviews_are_one_way_and_finalize_explicitly(approved_boundary_repo):
    repo = approved_boundary_repo
    _make_pending(repo)
    for review_type in ("jurisdiction_scope", "reuse_terms", "geometry_qa"):
        result = _decide(repo, review_type)
        assert result["promotionEligible"] is False

    result = finalize_boundary_promotion(repo, "bangalore")

    assert result["promotionEligible"] is True
    assert result["reviewCounts"]["approved"] == 3


def test_final_decision_cannot_be_overwritten(approved_boundary_repo):
    repo = approved_boundary_repo
    _make_pending(repo)
    _decide(repo, "geometry_qa")

    with pytest.raises(ValueError, match="already has a final decision"):
        _decide(repo, "geometry_qa", decision="rejected")


def test_rejection_keeps_contract_valid_but_blocks_finalization(approved_boundary_repo):
    repo = approved_boundary_repo
    _make_pending(repo)
    _decide(repo, "jurisdiction_scope", decision="rejected")

    gate = validate_boundary_promotion(repo, "bengaluru")
    assert gate["contractValid"] is True
    assert gate["promotionEligible"] is False
    with pytest.raises(ValueError, match="must be approved"):
        finalize_boundary_promotion(repo, "bengaluru")


def test_failed_post_write_validation_rolls_back(approved_boundary_repo, monkeypatch):
    repo = approved_boundary_repo
    _make_pending(repo)
    path = repo / "data/cities/bengaluru/metadata/boundary_promotion.json"
    original = path.read_bytes()
    calls = 0
    real_validate = review_decisions.validate_boundary_promotion

    def fail_second_validation(repo_root, city_id):
        nonlocal calls
        calls += 1
        if calls == 2:
            return {"contractValid": False, "errors": ["simulated failure"]}
        return real_validate(repo_root, city_id)

    monkeypatch.setattr(review_decisions, "validate_boundary_promotion", fail_second_validation)
    with pytest.raises(RuntimeError, match="simulated failure"):
        _decide(repo, "geometry_qa")

    assert path.read_bytes() == original
