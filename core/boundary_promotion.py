"""Fail-closed review contract for promoting a city boundary candidate.

Parsing a file is not evidence that it represents the intended jurisdiction.
This module validates the records needed before a candidate may be promoted;
it deliberately never copies files or changes the city catalog.
"""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlparse

from .cities import normalize_city_key
from .city_jurisdiction import jurisdiction_contract


REQUIRED_REVIEW_TYPES = frozenset({"jurisdiction_scope", "reuse_terms", "geometry_qa"})
ALLOWED_STATUSES = frozenset({"blocked", "review_required", "approved"})
ALLOWED_REVIEW_DECISIONS = frozenset({"pending", "approved", "rejected"})
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")


def _file_sha256(path: Path) -> str:
    digest = sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _https_url(value: object) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc)


def _iso_date(value: object) -> bool:
    if not isinstance(value, str):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _city_file(repo_root: Path, city_id: str, value: object, field: str, errors: list[str]) -> Path | None:
    if not isinstance(value, str) or not value.strip():
        errors.append(f"{field} must be a non-empty repository-relative path.")
        return None
    root = repo_root.resolve()
    city_root = (root / "data" / "cities" / city_id).resolve()
    path = (root / value).resolve()
    if path != city_root and city_root not in path.parents:
        errors.append(f"{field} must remain inside data/cities/{city_id}.")
        return None
    if not path.is_file():
        errors.append(f"{field} does not exist: {value}")
        return None
    return path


def _validate_hash(path: Path | None, expected: object, field: str, errors: list[str]) -> None:
    if not isinstance(expected, str) or not SHA256_PATTERN.fullmatch(expected):
        errors.append(f"{field} must be a lowercase SHA-256 digest.")
    elif path is not None:
        actual = _file_sha256(path)
        if actual != expected:
            errors.append(f"{field} does not match {path.name}: expected {expected}, got {actual}.")


def validate_boundary_promotion(repo_root: Path, city_id: str | None) -> dict[str, object]:
    """Validate one city's boundary-promotion decision without mutating state."""
    key = normalize_city_key(city_id)
    record_path = repo_root / "data" / "cities" / key / "metadata" / "boundary_promotion.json"
    if not record_path.is_file():
        return {
            "cityId": key,
            "contractValid": True,
            "status": "not_started",
            "promotionEligible": False,
            "errors": [],
            "nextSteps": ["Create a boundary_promotion.json review record after acquiring an immutable candidate."],
        }
    try:
        payload = json.loads(record_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {
            "cityId": key,
            "contractValid": False,
            "status": "blocked",
            "promotionEligible": False,
            "errors": [f"Boundary promotion record is not valid JSON: {exc}"],
            "nextSteps": ["Repair the boundary promotion record."],
        }
    if not isinstance(payload, dict):
        return {
            "cityId": key,
            "contractValid": False,
            "status": "blocked",
            "promotionEligible": False,
            "errors": ["Boundary promotion record must be a JSON object."],
            "nextSteps": ["Repair the boundary promotion record."],
        }

    errors: list[str] = []
    status = payload.get("status")
    if payload.get("schemaVersion") != 1:
        errors.append("schemaVersion must be 1.")
    try:
        record_city = normalize_city_key(str(payload.get("cityId")))
    except ValueError:
        record_city = ""
    if record_city != key:
        errors.append("cityId must match the city being validated.")
    if status not in ALLOWED_STATUSES:
        errors.append(f"status must be one of {sorted(ALLOWED_STATUSES)}.")

    blocking_reasons = payload.get("blockingReasons")
    if status == "blocked":
        if not isinstance(blocking_reasons, list) or not blocking_reasons or not all(
            isinstance(item, str) and item.strip() for item in blocking_reasons
        ):
            errors.append("A blocked record must declare at least one non-empty blocking reason.")
        return {
            "cityId": key,
            "contractValid": not errors,
            "status": status,
            "promotionEligible": False,
            "errors": errors,
            "blockingReasons": blocking_reasons if isinstance(blocking_reasons, list) else [],
            "nextSteps": ["Resolve every blocking reason, preserve the immutable source, then move to review_required."],
        }

    source = payload.get("source")
    jurisdiction = payload.get("jurisdiction")
    transformation = payload.get("transformation")
    validation = payload.get("validation")
    reviews = payload.get("reviews")
    if not isinstance(source, dict):
        errors.append("source must be an object.")
        source = {}
    if not isinstance(jurisdiction, dict):
        errors.append("jurisdiction must be an object.")
        jurisdiction = {}
    if not isinstance(transformation, dict):
        errors.append("transformation must be an object.")
        transformation = {}
    if not isinstance(validation, dict):
        errors.append("validation must be an object.")
        validation = {}
    if not isinstance(reviews, list):
        errors.append("reviews must be an array.")
        reviews = []

    for field in ("sourceUrl", "publisher", "licenseOrReuseTerms", "retrievedAt"):
        if not isinstance(source.get(field), str) or not str(source[field]).strip():
            errors.append(f"source.{field} must be a non-empty string.")
    if source.get("sourceUrl") is not None and not _https_url(source.get("sourceUrl")):
        errors.append("source.sourceUrl must be an HTTPS URL.")
    if source.get("retrievedAt") is not None and not _iso_date(source.get("retrievedAt")):
        errors.append("source.retrievedAt must be an ISO date.")
    source_path = _city_file(repo_root, key, source.get("artifact"), "source.artifact", errors)
    _validate_hash(source_path, source.get("sha256"), "source.sha256", errors)
    source_receipt_value = source.get("sourceReceipt")
    if source_receipt_value is not None:
        receipt_path = _city_file(
            repo_root, key, source_receipt_value, "source.sourceReceipt", errors,
        )
        if receipt_path is not None:
            from .source_acquisition import load_valid_source_receipt
            try:
                receipt = load_valid_source_receipt(repo_root, receipt_path)
            except ValueError as exc:
                errors.append(str(exc))
            else:
                expected_pairs = {
                    "artifact": "artifact",
                    "sha256": "sha256",
                    "sourceUrl": "sourceUrl",
                    "publisher": "publisher",
                    "retrievedAt": "retrievedAt",
                    "licenseOrReuseTerms": "reuseTerms",
                }
                for source_field, receipt_field in expected_pairs.items():
                    if source.get(source_field) != receipt.get(receipt_field):
                        errors.append(
                            f"source.{source_field} must match source receipt {receipt_field}."
                        )
    reuse_evidence_receipt_value = source.get("reuseEvidenceReceipt")
    if reuse_evidence_receipt_value is not None:
        reuse_receipt_path = _city_file(
            repo_root, key, reuse_evidence_receipt_value,
            "source.reuseEvidenceReceipt", errors,
        )
        if reuse_receipt_path is not None:
            from .source_acquisition import load_valid_source_receipt

            try:
                reuse_receipt = load_valid_source_receipt(repo_root, reuse_receipt_path)
            except ValueError as exc:
                errors.append(str(exc))
            else:
                if reuse_receipt.get("sourceRole") != "reuse_terms_evidence":
                    errors.append(
                        "source.reuseEvidenceReceipt must reference reuse_terms_evidence."
                    )
                if source.get("reuseEvidenceUrl") != reuse_receipt.get("sourceUrl"):
                    errors.append(
                        "source.reuseEvidenceUrl must match the reuse evidence receipt sourceUrl."
                    )

    selected_id = jurisdiction.get("id")
    selected_type = jurisdiction.get("type")
    for field in ("id", "type", "authority", "notificationOrDatasetVersion"):
        if not isinstance(jurisdiction.get(field), str) or not str(jurisdiction[field]).strip():
            errors.append(f"jurisdiction.{field} must be a non-empty string.")
    if not _https_url(jurisdiction.get("authoritativeCrosscheckUrl")):
        errors.append("jurisdiction.authoritativeCrosscheckUrl must be an HTTPS URL.")
    if jurisdiction.get("crosscheckResult") != "matched":
        errors.append("jurisdiction.crosscheckResult must be 'matched'.")
    if not _iso_date(jurisdiction.get("crosscheckedAt")):
        errors.append("jurisdiction.crosscheckedAt must be an ISO date.")

    decision = jurisdiction_contract(repo_root, key)
    if decision is not None:
        selected = decision.get("selected") if isinstance(decision, dict) else None
        if decision.get("status") != "ready" or not isinstance(selected, dict):
            errors.append("The city jurisdiction decision must be ready before boundary approval.")
        elif selected.get("id") != selected_id or selected.get("type") != selected_type:
            errors.append("Boundary jurisdiction must exactly match the selected city jurisdiction.")

    if not isinstance(transformation.get("sourceCrs"), str) or not transformation.get("sourceCrs"):
        errors.append("transformation.sourceCrs must be a non-empty string.")
    if transformation.get("targetCrs") != "EPSG:4326":
        errors.append("transformation.targetCrs must be EPSG:4326.")
    if not isinstance(transformation.get("method"), str) or not transformation.get("method"):
        errors.append("transformation.method must describe the deterministic conversion.")
    derived_path = _city_file(repo_root, key, transformation.get("derivedArtifact"), "transformation.derivedArtifact", errors)
    _validate_hash(derived_path, transformation.get("derivedSha256"), "transformation.derivedSha256", errors)

    report_path = _city_file(repo_root, key, validation.get("candidateReport"), "validation.candidateReport", errors)
    candidate_report: dict[str, object] = {}
    if report_path is not None:
        try:
            loaded = json.loads(report_path.read_text(encoding="utf-8"))
            candidate_report = loaded if isinstance(loaded, dict) else {}
        except (OSError, json.JSONDecodeError):
            errors.append("validation.candidateReport must contain valid JSON.")
    if candidate_report:
        if candidate_report.get("cityId") != key:
            errors.append("Candidate report cityId must match the promotion record.")
        if candidate_report.get("valid") is not True:
            errors.append("Candidate report must pass geometry validation.")
        if candidate_report.get("candidateOnly") is not True or candidate_report.get("registrationEligible") is not False:
            errors.append("Candidate report must preserve candidate-only, non-promoted semantics.")
        if candidate_report.get("sha256") != source.get("sha256"):
            errors.append("Candidate report source hash must match source.sha256.")
        candidate_repaired = candidate_report.get("repairApplied") is True
        declared_repaired = validation.get("repairApplied") is True
        if candidate_repaired != declared_repaired and (
            candidate_repaired or "repairApplied" in validation
        ):
            errors.append("validation.repairApplied must exactly match the candidate report.")
        if candidate_repaired:
            if candidate_report.get("sourceTopologyValid") is not False:
                errors.append("A repaired candidate must preserve sourceTopologyValid=false.")
            if validation.get("sourceTopologyValid") is not False:
                errors.append(
                    "validation.sourceTopologyValid must disclose the invalid source topology."
                )
            if validation.get("repairDetails") != candidate_report.get("repairs"):
                errors.append("validation.repairDetails must exactly match the candidate report.")
            if "shapely.make_valid" not in str(transformation.get("method", "")):
                errors.append(
                    "A repaired candidate transformation must disclose shapely.make_valid."
                )
    if validation.get("areaCheck") != "passed":
        errors.append("validation.areaCheck must be 'passed'.")
    if validation.get("topologyCheck") != "passed":
        errors.append("validation.topologyCheck must be 'passed'.")
    if validation.get("boundsCheck") != "passed":
        errors.append("validation.boundsCheck must be 'passed'.")
    crosscheck_value = validation.get("crosscheckReport")
    if crosscheck_value is not None:
        crosscheck_path = _city_file(
            repo_root, key, crosscheck_value, "validation.crosscheckReport", errors,
        )
        if crosscheck_path is not None:
            from .boundary_crosscheck import validate_boundary_crosscheck

            crosscheck = validate_boundary_crosscheck(
                repo_root, key, crosscheck_path, candidate_sha256=str(source.get("sha256", "")),
            )
            errors.extend(f"Boundary cross-check: {error}" for error in crosscheck["errors"])
    review_evidence_value = validation.get("reviewEvidencePackage")
    if review_evidence_value is not None:
        review_evidence_path = _city_file(
            repo_root, key, review_evidence_value,
            "validation.reviewEvidencePackage", errors,
        )
        if review_evidence_path is not None:
            from .boundary_review_evidence import validate_boundary_review_evidence

            review_evidence = validate_boundary_review_evidence(
                repo_root, key, review_evidence_path,
            )
            errors.extend(
                f"Boundary review evidence: {error}"
                for error in review_evidence["errors"]
            )

    review_types: set[str] = set()
    for index, review in enumerate(reviews):
        if not isinstance(review, dict):
            errors.append(f"reviews[{index}] must be an object.")
            continue
        review_type = review.get("type")
        if not isinstance(review_type, str) or review_type not in REQUIRED_REVIEW_TYPES:
            errors.append(f"reviews[{index}].type must be one of {sorted(REQUIRED_REVIEW_TYPES)}.")
            continue
        if review_type in review_types:
            errors.append(f"Review type {review_type!r} must appear exactly once.")
        review_types.add(review_type)
        review_decision = review.get("decision")
        if not isinstance(review.get("reviewer"), str) or not str(review["reviewer"]).strip():
            errors.append(f"Review {review_type!r} must declare reviewer.")
        if review_decision not in ALLOWED_REVIEW_DECISIONS:
            errors.append(
                f"Review {review_type!r} decision must be one of "
                f"{sorted(ALLOWED_REVIEW_DECISIONS)}."
            )
        if review_decision == "pending":
            if status == "approved":
                errors.append(f"Approved promotion cannot contain pending review {review_type!r}.")
            for field in ("reviewedAt", "evidence"):
                if review.get(field) not in (None, ""):
                    errors.append(f"Pending review {review_type!r} must not declare {field}.")
        else:
            for field in ("reviewedAt", "evidence"):
                if not isinstance(review.get(field), str) or not str(review[field]).strip():
                    errors.append(f"Review {review_type!r} must declare {field}.")
            if review.get("reviewedAt") is not None and not _iso_date(review.get("reviewedAt")):
                errors.append(f"Review {review_type!r} reviewedAt must be an ISO date.")
            if status == "approved" and review_decision != "approved":
                errors.append(f"Approved promotion requires review {review_type!r} to be approved.")
    missing_reviews = REQUIRED_REVIEW_TYPES - review_types
    if missing_reviews:
        errors.append(f"Missing required review types: {sorted(missing_reviews)}.")

    review_counts = {
        decision: sum(
            1 for review in reviews
            if isinstance(review, dict) and review.get("decision") == decision
        )
        for decision in ALLOWED_REVIEW_DECISIONS
    }
    eligible = status == "approved" and review_counts["approved"] == len(REQUIRED_REVIEW_TYPES) and not errors
    return {
        "cityId": key,
        "contractValid": not errors,
        "status": status,
        "promotionEligible": eligible,
        "errors": errors,
        "checkedArtifacts": sum(path is not None for path in (source_path, derived_path, report_path)),
        "reviewCounts": review_counts,
        "nextSteps": [] if eligible else [
            (
                "Resolve contract errors before continuing boundary review."
                if errors else
                "Complete every required review before registering the boundary."
            )
        ],
    }

