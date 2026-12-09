"""City-neutral review dossier contract for non-promoted thermal candidates."""

from __future__ import annotations

from hashlib import sha256
import json
import os
from pathlib import Path
import tempfile
from datetime import date

from .cities import normalize_city_key
from .thermal_candidate import validate_thermal_candidate


REVIEW_GATES = ("source_and_qa", "spatial_coverage", "interpretation_and_scope")


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _dossier_path(repo_root: Path, city_id: str) -> Path:
    return repo_root / "data" / "cities" / city_id / "metadata" / "thermal_candidate_review.json"


def _atomic_write(path: Path, payload: dict[str, object]) -> None:
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "w", encoding="utf-8") as stream:
            json.dump(payload, stream, indent=2)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, path)
    finally:
        Path(temporary_name).unlink(missing_ok=True)


def build_thermal_candidate_review(repo_root: Path, city_id: str, metadata_path: Path) -> dict[str, object]:
    """Build deterministic review evidence without approving or promoting it."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    metadata_path = metadata_path.resolve()
    validation = validate_thermal_candidate(root, key, metadata_path)
    if validation.get("valid") is not True:
        raise ValueError("Thermal candidate failed validation: " + "; ".join(str(item) for item in validation.get("errors", [])))
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    approval = metadata["processingApproval"]
    plan_path = (root / approval["plan"]).resolve()
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    qa_path = (root / plan["sceneQa"]["path"]).resolve()
    qa = json.loads(qa_path.read_text(encoding="utf-8"))
    boundary_path = (root / qa["boundary"]).resolve()
    selected = next((scene for scene in qa["scenes"] if scene.get("sceneId") == metadata["sceneId"]), None)
    if not selected or selected.get("qaRank") != 1:
        raise ValueError("Candidate scene is not the top-ranked scene in the checksum-bound QA report.")
    coverage = float(metadata["coverageFractionWithinBoundary"])
    checks = [
        {"id": "candidate_contract", "passed": True, "detail": "Candidate arrays, mask, units, paths, checksums, and non-promotion state passed."},
        {"id": "qa_selection", "passed": selected["sceneId"] == metadata["sceneId"], "detail": "Candidate matches the approved top-ranked QA scene."},
        {"id": "boundary_binding", "passed": _digest(boundary_path) == qa["boundarySha256"], "detail": "QA report remains bound to the canonical boundary checksum."},
        {"id": "within_boundary_coverage", "passed": coverage >= 0.95, "detail": f"Post-reprojection valid coverage is {coverage:.6%}; the generic review floor is 95%."},
        {"id": "non_promotion", "passed": metadata.get("outputsPromoted") is False, "detail": "Candidate remains unavailable to released map and scenario capabilities."},
    ]
    if not all(check["passed"] for check in checks):
        raise ValueError("Thermal candidate review automated checks did not all pass.")
    return {
        "schemaVersion": 1,
        "cityId": key,
        "status": "review_required",
        "truthStatus": "candidate_review_not_released_evidence",
        "outputsPromoted": False,
        "candidate": str(metadata_path.relative_to(root)),
        "candidateSha256": _digest(metadata_path),
        "sceneId": metadata["sceneId"],
        "evidenceChain": {
            "boundary": qa["boundary"],
            "boundarySha256": qa["boundarySha256"],
            "sceneQa": plan["sceneQa"]["path"],
            "sceneQaSha256": plan["sceneQa"]["sha256"],
            "processingPlan": approval["plan"],
            "processingPlanSha256": approval["planSha256"],
        },
        "automatedChecks": checks,
        "reviewGates": [{"id": gate, "decision": "pending", "reviewer": None, "reviewedAt": None, "evidence": None} for gate in REVIEW_GATES],
        "promotionEligible": False,
        "limitations": metadata["limitations"],
        "nextStep": "Assign accountable reviewers for source/QA, spatial coverage, and interpretation/scope. Promotion remains impossible while any decision is pending.",
    }


def validate_thermal_candidate_review(repo_root: Path, city_id: str, dossier_path: Path) -> dict[str, object]:
    """Fail closed when a dossier or any linked evidence has drifted."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    errors: list[str] = []
    try:
        dossier = json.loads(dossier_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": key, "valid": False, "promotionEligible": False, "errors": [f"Review dossier is unreadable: {exc}"]}
    candidate = dossier.get("candidate")
    candidate_path = (root / candidate).resolve() if isinstance(candidate, str) else None
    if candidate_path is None or not candidate_path.is_file() or _digest(candidate_path) != dossier.get("candidateSha256"):
        errors.append("Candidate metadata is missing or no longer matches the review dossier.")
    else:
        try:
            expected = build_thermal_candidate_review(root, key, candidate_path)
        except ValueError as exc:
            errors.append(str(exc))
        else:
            for field in ("schemaVersion", "cityId", "truthStatus", "outputsPromoted", "sceneId", "evidenceChain", "automatedChecks", "limitations"):
                if dossier.get(field) != expected.get(field):
                    errors.append(f"Review dossier field {field} does not match current evidence.")
    gates = dossier.get("reviewGates") if isinstance(dossier.get("reviewGates"), list) else []
    status = dossier.get("status")
    if status not in {"review_required", "approved"}:
        errors.append("Review dossier status must be review_required or approved.")
    if [gate.get("id") for gate in gates if isinstance(gate, dict)] != list(REVIEW_GATES):
        errors.append("Review dossier must contain the exact ordered reviewer gates.")
    decisions_complete = bool(gates) and all(
        isinstance(gate, dict)
        and gate.get("decision") == "approved"
        and isinstance(gate.get("reviewer"), str) and gate["reviewer"].strip()
        and isinstance(gate.get("reviewedAt"), str) and gate["reviewedAt"]
        and isinstance(gate.get("evidence"), str) and gate["evidence"].strip()
        for gate in gates
    )
    promotion_eligible = not errors and decisions_complete and status == "approved"
    if dossier.get("promotionEligible") is not promotion_eligible:
        errors.append("promotionEligible does not match the validated reviewer decisions.")
        promotion_eligible = False
    return {"cityId": key, "valid": not errors, "promotionEligible": promotion_eligible, "errors": errors}


def record_thermal_candidate_review(
    repo_root: Path,
    city_id: str,
    *,
    review_type: str,
    decision: str,
    reviewer: str,
    reviewed_at: str,
    evidence: str,
) -> dict[str, object]:
    """Record one irreversible reviewer decision without finalizing promotion."""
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
    path = _dossier_path(root, key)
    gate = validate_thermal_candidate_review(root, key, path)
    if gate.get("valid") is not True:
        raise ValueError(f"Thermal candidate review dossier is invalid: {gate.get('errors', [])}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("status") != "review_required":
        raise ValueError("An approved thermal candidate review dossier is immutable.")
    target = next((item for item in payload["reviewGates"] if item.get("id") == review_type), None)
    if not isinstance(target, dict) or target.get("decision") != "pending":
        raise ValueError(f"Review {review_type!r} is missing or already final.")
    target.update({"decision": decision, "reviewer": reviewer, "reviewedAt": reviewed_at, "evidence": evidence})
    original = path.read_bytes()
    _atomic_write(path, payload)
    updated = validate_thermal_candidate_review(root, key, path)
    if updated.get("valid") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Updated thermal review failed validation: {updated.get('errors', [])}")
    return updated


def finalize_thermal_candidate_review(repo_root: Path, city_id: str) -> dict[str, object]:
    """Finalize only after every immutable reviewer decision is approved."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    path = _dossier_path(root, key)
    gate = validate_thermal_candidate_review(root, key, path)
    if gate.get("valid") is not True:
        raise ValueError(f"Thermal candidate review dossier is invalid: {gate.get('errors', [])}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("status") != "review_required":
        raise ValueError("Thermal candidate review must be review_required before finalization.")
    incomplete = [gate["id"] for gate in payload["reviewGates"] if gate.get("decision") != "approved"]
    if incomplete:
        raise ValueError(f"All thermal candidate reviews must be approved before finalization: {incomplete}")
    original = path.read_bytes()
    payload["status"] = "approved"
    payload["promotionEligible"] = True
    payload["nextStep"] = "Promote this exact checksum-bound candidate through the thermal promotion transaction; do not edit runtime manifests by hand."
    _atomic_write(path, payload)
    finalized = validate_thermal_candidate_review(root, key, path)
    if finalized.get("promotionEligible") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Finalized thermal review failed validation: {finalized.get('errors', [])}")
    return finalized
