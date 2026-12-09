"""Explicit activation transaction for boundary-bound thermal research."""

from __future__ import annotations

from datetime import date
import json
import os
from pathlib import Path
import tempfile

from .boundary_promotion import validate_boundary_promotion
from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key
from .thermal_acquisition_plan import validate_thermal_acquisition_plan


def activate_thermal_research(
    repo_root: Path,
    city_id: str,
    *,
    start: str,
    end: str,
    reviewer: str,
    reviewed_at: str,
    evidence: str,
) -> dict[str, object]:
    """Move a prepared plan to research after boundary and window review."""
    key = normalize_city_key(city_id)
    for label, value in (("start", start), ("end", end), ("reviewed_at", reviewed_at)):
        try:
            date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError(f"{label} must be an ISO date.") from exc
    if start > end:
        raise ValueError("start must not follow end.")
    if not reviewer.strip() or not evidence.strip():
        raise ValueError("reviewer and evidence must be non-empty.")
    boundary = validate_boundary_promotion(repo_root, key)
    if boundary.get("promotionEligible") is not True:
        raise ValueError("A promotion-eligible boundary is required before thermal research activation.")
    path = repo_root / "data" / "cities" / key / "metadata" / "thermal_acquisition_plan.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or payload.get("status") != "blocked_by_boundary":
        raise ValueError("Thermal plan must be in blocked_by_boundary before activation.")
    payload["status"] = "research"
    payload["blockingReasons"] = []
    discovery = payload.get("discoveryPolicy")
    if not isinstance(discovery, dict):
        raise ValueError("Thermal plan discoveryPolicy must be an object.")
    discovery["dateWindow"] = {"start": start, "end": end}
    discovery["dateWindowReview"] = {
        "decision": "approved", "reviewer": reviewer,
        "reviewedAt": reviewed_at, "evidence": evidence,
    }
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    original = path.read_bytes()
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(canonical_json_bytes(payload))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, path)
    finally:
        Path(temporary_name).unlink(missing_ok=True)
    result = validate_thermal_acquisition_plan(repo_root, key)
    if result.get("acquisitionEligible") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Activated thermal plan failed validation: {result.get('errors', [])}")
    return result
