"""One-way reviewer decisions and explicit boundary-promotion finalization."""

from __future__ import annotations

from datetime import date
import json
import os
from pathlib import Path
import tempfile

from .boundary_promotion import REQUIRED_REVIEW_TYPES, validate_boundary_promotion
from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key


def _record_path(repo_root: Path, city_id: str) -> Path:
    return repo_root / "data" / "cities" / city_id / "metadata" / "boundary_promotion.json"


def _atomic_replace(path: Path, payload: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(canonical_json_bytes(payload))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, path)
    finally:
        Path(temporary_name).unlink(missing_ok=True)


def record_boundary_review(
    repo_root: Path,
    city_id: str,
    *,
    review_type: str,
    decision: str,
    reviewer: str,
    reviewed_at: str,
    evidence: str,
) -> dict[str, object]:
    """Transition exactly one required review from pending to a final decision."""
    key = normalize_city_key(city_id)
    if review_type not in REQUIRED_REVIEW_TYPES:
        raise ValueError(f"review_type must be one of {sorted(REQUIRED_REVIEW_TYPES)}.")
    if decision not in {"approved", "rejected"}:
        raise ValueError("decision must be approved or rejected.")
    try:
        date.fromisoformat(reviewed_at)
    except ValueError as exc:
        raise ValueError("reviewed_at must be an ISO date.") from exc
    if not reviewer.strip() or not evidence.strip():
        raise ValueError("reviewer and evidence must be non-empty.")
    registration = repo_root / "data" / "cities" / key / "metadata" / "boundary_registration.json"
    if registration.exists():
        raise ValueError("A registered boundary review record is immutable.")
    gate = validate_boundary_promotion(repo_root, key)
    if gate.get("contractValid") is not True or gate.get("status") != "review_required":
        raise ValueError(f"Boundary must have a valid review_required record: {gate.get('errors', [])}")
    path = _record_path(repo_root, key)
    payload = json.loads(path.read_text(encoding="utf-8"))
    reviews = payload["reviews"]
    target = next((item for item in reviews if item.get("type") == review_type), None)
    if not isinstance(target, dict):
        raise ValueError(f"Required review {review_type!r} is missing.")
    if target.get("decision") != "pending":
        raise ValueError(f"Review {review_type!r} already has a final decision.")
    target.update({
        "decision": decision,
        "reviewer": reviewer,
        "reviewedAt": reviewed_at,
        "evidence": evidence,
    })
    original = path.read_bytes()
    _atomic_replace(path, payload)
    updated = validate_boundary_promotion(repo_root, key)
    if updated.get("contractValid") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Updated review record failed validation: {updated.get('errors', [])}")
    return updated


def finalize_boundary_promotion(repo_root: Path, city_id: str) -> dict[str, object]:
    """Move review_required to approved only after every review is approved."""
    key = normalize_city_key(city_id)
    registration = repo_root / "data" / "cities" / key / "metadata" / "boundary_registration.json"
    if registration.exists():
        raise ValueError("A registered boundary promotion record is immutable.")
    gate = validate_boundary_promotion(repo_root, key)
    if gate.get("contractValid") is not True or gate.get("status") != "review_required":
        raise ValueError(f"Boundary must have a valid review_required record: {gate.get('errors', [])}")
    path = _record_path(repo_root, key)
    original = path.read_bytes()
    payload = json.loads(original)
    decisions = {
        review.get("type"): review.get("decision")
        for review in payload.get("reviews", [])
        if isinstance(review, dict)
    }
    incomplete = sorted(
        review_type for review_type in REQUIRED_REVIEW_TYPES
        if decisions.get(review_type) != "approved"
    )
    if incomplete:
        raise ValueError(f"All required reviews must be approved before finalization: {incomplete}")
    payload["status"] = "approved"
    _atomic_replace(path, payload)
    finalized = validate_boundary_promotion(repo_root, key)
    if finalized.get("promotionEligible") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Finalized promotion failed validation: {finalized.get('errors', [])}")
    return finalized
