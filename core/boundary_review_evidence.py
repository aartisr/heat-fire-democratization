"""Build and validate a non-decisional dossier for human boundary reviewers."""

from __future__ import annotations

from datetime import date
import json
from pathlib import Path

from .boundary_crosscheck import validate_boundary_crosscheck
from .cities import normalize_city_key
from .source_acquisition import load_valid_source_receipt


def _load_object(path: Path, label: str) -> dict[str, object]:
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ValueError(f"{label} is unreadable: {exc}") from exc
    if not isinstance(payload, dict):
        raise ValueError(f"{label} must be a JSON object.")
    return payload


def _receipt_summary(repo_root: Path, receipt_path: Path) -> dict[str, object]:
    receipt = load_valid_source_receipt(repo_root, receipt_path)
    return {
        "sourceId": receipt["sourceId"],
        "sourceRole": receipt["sourceRole"],
        "receipt": receipt_path.resolve().relative_to(repo_root.resolve()).as_posix(),
        "artifact": receipt["artifact"],
        "sourceUrl": receipt["sourceUrl"],
        "sha256": receipt["sha256"],
    }


def build_boundary_review_evidence(
    repo_root: Path,
    city_id: str,
    *,
    generated_at: str,
    legal_reference_receipts: list[Path],
    review_decisions_at_generation: dict[str, str] | None = None,
    allow_approved_for_recomputation: bool = False,
) -> dict[str, object]:
    """Assemble verified facts and unresolved questions without deciding reviews."""
    key = normalize_city_key(city_id)
    try:
        date.fromisoformat(generated_at)
    except ValueError as exc:
        raise ValueError("generated_at must be an ISO date.") from exc
    city_root = repo_root / "data" / "cities" / key
    promotion = _load_object(city_root / "metadata" / "boundary_promotion.json", "Promotion record")
    allowed_statuses = (
        {"review_required", "approved"}
        if allow_approved_for_recomputation else {"review_required"}
    )
    if promotion.get("status") not in allowed_statuses:
        raise ValueError("Review evidence may be built only for review_required promotion.")
    source = promotion.get("source")
    jurisdiction = promotion.get("jurisdiction")
    validation = promotion.get("validation")
    if not all(isinstance(value, dict) for value in (source, jurisdiction, validation)):
        raise ValueError("Promotion source, jurisdiction, and validation must be objects.")

    candidate_report_path = repo_root / str(validation["candidateReport"])
    crosscheck_path = repo_root / str(validation["crosscheckReport"])
    candidate_report = _load_object(candidate_report_path, "Candidate report")
    crosscheck = _load_object(crosscheck_path, "Cross-check report")
    crosscheck_validation = validate_boundary_crosscheck(
        repo_root, key, crosscheck_path, candidate_sha256=str(source["sha256"]),
    )
    if crosscheck_validation["valid"] is not True:
        raise ValueError(f"Cross-check report is invalid: {crosscheck_validation['errors']}")

    source_receipt = _receipt_summary(repo_root, repo_root / str(source["sourceReceipt"]))
    reuse_receipt = _receipt_summary(
        repo_root, repo_root / str(source["reuseEvidenceReceipt"]),
    )
    legal_references = [_receipt_summary(repo_root, path) for path in legal_reference_receipts]
    for reference in legal_references:
        if reference["sourceRole"] != "jurisdiction_notification":
            raise ValueError("Every legal reference receipt must have jurisdiction_notification role.")

    observed_area = float(candidate_report["areaKm2"])
    expected_area = float(candidate_report["expectedAreaKm2"])
    difference = observed_area - expected_area
    difference_pct = difference / expected_area * 100
    reviews = promotion.get("reviews")
    review_states = (
        dict(review_decisions_at_generation)
        if review_decisions_at_generation is not None
        else {
            str(review.get("type")): str(review.get("decision"))
            for review in reviews if isinstance(review, dict)
        } if isinstance(reviews, list) else {}
    )

    return {
        "schemaVersion": 1,
        "cityId": key,
        "generatedAt": generated_at,
        "status": "reviewer_ready",
        "promotionAllowed": False,
        "reviewDecisionScope": "snapshot_at_generation",
        "reviewDecisions": review_states,
        "jurisdictionScope": {
            "selectedId": jurisdiction["id"],
            "selectedType": jurisdiction["type"],
            "authority": jurisdiction["authority"],
            "notificationOrDatasetVersion": jurisdiction["notificationOrDatasetVersion"],
            "legalReferences": legal_references,
            "candidateAreaKm2": observed_area,
            "officialAreaReferenceKm2": expected_area,
            "differenceKm2": round(difference, 4),
            "differencePct": round(difference_pct, 4),
            "unresolvedQuestions": [
                "Confirm that the acquired outer boundary is the legally intended selected jurisdiction.",
                "Reconcile the candidate area with the official area reference before approval.",
                "Confirm the notification schedule and GIS geometry describe the same effective boundary.",
            ],
        },
        "reuseTerms": {
            "claim": source["licenseOrReuseTerms"],
            "sourceReceipt": source_receipt,
            "evidenceReceipt": reuse_receipt,
            "unresolvedQuestions": [
                "Confirm that the portal's Public Domain label authorizes repository redistribution.",
                "Confirm attribution and downstream notice requirements.",
            ],
        },
        "geometryQa": {
            "candidateReport": validation["candidateReport"],
            "crosscheckReport": validation["crosscheckReport"],
            "sourceTopologyValid": candidate_report["sourceTopologyValid"],
            "repairApplied": candidate_report["repairApplied"],
            "repairs": candidate_report["repairs"],
            "metrics": crosscheck["metrics"],
            "unresolvedQuestions": [
                "Accept or reject the disclosed make_valid repair after independent visual inspection.",
                "Inspect the corporation union's internal micro-gaps separately from outer-boundary agreement.",
                "Confirm no narrow spike, hole, or disconnected part is hidden by area-only metrics.",
            ],
        },
        "instructions": (
            "This dossier contains verified inputs and measurements only. Use the one-way review command "
            "to record an accountable human decision; never infer approval from this file."
        ),
    }


def validate_boundary_review_evidence(
    repo_root: Path,
    city_id: str,
    report_path: Path,
) -> dict[str, object]:
    """Recompute the dossier from its immutable legal-reference receipts."""
    key = normalize_city_key(city_id)
    try:
        payload = _load_object(report_path, "Boundary review evidence")
        references = payload["jurisdictionScope"]["legalReferences"]
        reference_paths = [repo_root / str(reference["receipt"]) for reference in references]
        rebuilt = build_boundary_review_evidence(
            repo_root, key, generated_at=str(payload["generatedAt"]),
            legal_reference_receipts=reference_paths,
            review_decisions_at_generation={
                str(review_type): str(decision)
                for review_type, decision in payload["reviewDecisions"].items()
            },
            allow_approved_for_recomputation=True,
        )
    except (KeyError, TypeError, ValueError) as exc:
        return {"valid": False, "cityId": key, "errors": [str(exc)]}
    errors = [] if payload == rebuilt else [
        "Boundary review evidence does not match deterministic recomputation."
    ]
    return {"valid": not errors, "cityId": key, "errors": errors}
