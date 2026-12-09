"""Accountable, fail-closed review contract for scoped spectral releases."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import os
from pathlib import Path
import tempfile
from typing import Any

from .cities import normalize_city_key
from .independent_sensor_review import validate_independent_sensor_review
from .scoped_spectral_preflight import validate_scoped_spectral_preflight


REVIEW_GATES = (
    "technical_graph_and_sensitivity",
    "local_spatial_interpretation",
    "release_scope_and_limitations",
)


def _path(root: Path, city_id: str) -> Path:
    return root / "data" / "cities" / city_id / "metadata" / "scoped_spectral_review.json"


def _preflight_path(root: Path, city_id: str) -> Path:
    return root / "data" / "cities" / city_id / "metadata" / "scoped_spectral_preflight.json"


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _atomic_write(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary, path)
    finally:
        Path(temporary).unlink(missing_ok=True)


def build_scoped_spectral_review(repo_root: Path, city_id: str) -> dict[str, Any]:
    """Prepare review evidence without granting or implying publication."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    preflight_path = _preflight_path(root, key)
    preflight_validation = validate_scoped_spectral_preflight(root, key, preflight_path)
    if preflight_validation.get("valid") is not True:
        raise ValueError(f"Scoped spectral preflight is invalid: {preflight_validation.get('errors', [])}")
    preflight = json.loads(preflight_path.read_text(encoding="utf-8"))
    independent = validate_independent_sensor_review(root, key)
    prerequisites = {
        "preflightCurrent": True,
        "machineChecksPassed": all(preflight.get("machineChecks", {}).values()),
        "independentSensorReviewComplete": independent.get("reviewComplete") is True,
    }
    blockers = []
    if not prerequisites["independentSensorReviewComplete"]:
        blockers.append("Complete the checksum-current independent-sensor review before finalizing this release review.")
    return {
        "schemaVersion": 1,
        "cityId": key,
        "status": "review_required",
        "truthStatus": "scoped_spectral_review_not_released_evidence",
        "preflight": str(preflight_path.relative_to(root)),
        "preflightSha256": _digest(preflight_path),
        "featureCounts": preflight.get("featureCounts", {}),
        "artifacts": preflight.get("artifacts", []),
        "prerequisites": prerequisites,
        "prerequisiteBlockers": blockers,
        "reviewGates": [
            {"id": gate, "decision": "pending", "reviewer": None, "reviewedAt": None, "evidence": None}
            for gate in REVIEW_GATES
        ],
        "reviewComplete": False,
        "releaseEligible": False,
        "outputsPromoted": False,
        "limitations": [
            "The candidate is a component-level investigation surface, not a citywide causal model or project recommendation.",
            "Resolution sensitivity must remain visible in interpretation and release notes.",
            "Thermal, Cheeger, Fiedler, cooling-access, and action-readiness fields retain distinct meanings and scales.",
            "Publication requires a separate atomic promotion transaction; this review cannot edit the active map manifest.",
        ],
        "nextStep": "Resolve prerequisite blockers, record all three named review decisions, finalize this dossier, then use the scoped promotion transaction.",
    }


def validate_scoped_spectral_review(repo_root: Path, city_id: str) -> dict[str, Any]:
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    path = _path(root, key)
    if not path.is_file():
        return {"cityId": key, "valid": True, "status": "not_started", "reviewComplete": False, "releaseEligible": False, "errors": []}
    errors: list[str] = []
    try:
        dossier = json.loads(path.read_text(encoding="utf-8"))
        expected = build_scoped_spectral_review(root, key)
    except (OSError, ValueError, json.JSONDecodeError) as exc:
        return {"cityId": key, "valid": False, "status": "invalid", "reviewComplete": False, "releaseEligible": False, "errors": [str(exc)]}
    for field in (
        "schemaVersion", "cityId", "truthStatus", "preflight", "preflightSha256",
        "featureCounts", "artifacts", "prerequisites", "prerequisiteBlockers",
        "outputsPromoted", "limitations",
    ):
        if dossier.get(field) != expected.get(field):
            errors.append(f"Scoped spectral review field {field} has drifted from current evidence.")
    gates = dossier.get("reviewGates") if isinstance(dossier.get("reviewGates"), list) else []
    if [gate.get("id") for gate in gates if isinstance(gate, dict)] != list(REVIEW_GATES):
        errors.append("Review dossier must contain the exact ordered accountability gates.")
    decisions: list[str] = []
    for gate in gates:
        if not isinstance(gate, dict):
            continue
        decision = gate.get("decision")
        decisions.append(str(decision))
        if decision not in {"pending", "approved", "rejected"}:
            errors.append(f"Review gate {gate.get('id')} has an invalid decision.")
        elif decision == "pending":
            if any(gate.get(field) not in {None, ""} for field in ("reviewer", "reviewedAt", "evidence")):
                errors.append("Pending review gates cannot contain reviewer evidence.")
        elif not all(isinstance(gate.get(field), str) and gate[field].strip() for field in ("reviewer", "reviewedAt", "evidence")):
            errors.append("Final review gates require reviewer, ISO date, and evidence.")
    prerequisites_met = all(expected["prerequisites"].values())
    complete = prerequisites_met and bool(gates) and all(decision == "approved" for decision in decisions)
    rejected = "rejected" in decisions
    expected_status = "approved" if complete else "rejected" if rejected else "review_required"
    if dossier.get("status") != expected_status:
        errors.append("Review status does not match prerequisites and reviewer decisions.")
    if dossier.get("reviewComplete") is not complete or dossier.get("releaseEligible") is not complete:
        errors.append("Review eligibility does not match prerequisites and reviewer decisions.")
    if dossier.get("outputsPromoted") is not False:
        errors.append("A review dossier cannot promote outputs.")
    return {
        "cityId": key,
        "valid": not errors,
        "status": dossier.get("status"),
        "reviewComplete": complete and not errors,
        "releaseEligible": complete and not errors,
        "errors": errors,
    }


def record_scoped_spectral_review(
    repo_root: Path,
    city_id: str,
    *,
    review_type: str,
    decision: str,
    reviewer: str,
    reviewed_at: str,
    evidence: str,
) -> dict[str, Any]:
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    if review_type not in REVIEW_GATES:
        raise ValueError(f"review_type must be one of {list(REVIEW_GATES)}.")
    if decision not in {"approved", "rejected"}:
        raise ValueError("decision must be approved or rejected.")
    try:
        date.fromisoformat(reviewed_at)
    except ValueError as exc:
        raise ValueError("reviewed_at must be an ISO date.") from exc
    if not reviewer.strip() or not evidence.strip():
        raise ValueError("reviewer and evidence must be non-empty.")
    path = _path(root, key)
    validation = validate_scoped_spectral_review(root, key)
    if validation.get("valid") is not True or validation.get("status") != "review_required":
        raise ValueError(f"Scoped spectral review is not recordable: {validation.get('errors', [])}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    target = next((gate for gate in payload["reviewGates"] if gate.get("id") == review_type), None)
    if not isinstance(target, dict) or target.get("decision") != "pending":
        raise ValueError(f"Review {review_type!r} is missing or already final.")
    target.update({"decision": decision, "reviewer": reviewer, "reviewedAt": reviewed_at, "evidence": evidence})
    if decision == "rejected":
        payload["status"] = "rejected"
    elif all(gate.get("decision") == "approved" for gate in payload["reviewGates"]):
        if not all(payload["prerequisites"].values()):
            raise ValueError("All prerequisites must pass before the final approval can be recorded.")
        payload["status"] = "approved"
        payload["reviewComplete"] = True
        payload["releaseEligible"] = True
        payload["nextStep"] = "Use the atomic scoped spectral promotion transaction; do not edit runtime manifests by hand."
    original = path.read_bytes()
    _atomic_write(path, payload)
    updated = validate_scoped_spectral_review(root, key)
    if updated.get("valid") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Updated scoped spectral review failed validation: {updated.get('errors', [])}")
    return updated
