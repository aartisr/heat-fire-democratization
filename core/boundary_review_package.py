"""Build a reproducible, non-promoted boundary review package.

The package is intentionally a preparation step: geometry is converted and
hashed, but every required review starts pending and no runtime boundary is
registered.  This keeps acquisition, human approval, and promotion separate.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import urlparse

from .boundary_candidate import inspect_boundary_candidate
from .cities import normalize_city_key
from .city_jurisdiction import jurisdiction_contract


def canonical_json_bytes(payload: object) -> bytes:
    """Serialize review artifacts deterministically for stable checksums."""
    return (json.dumps(payload, indent=2, sort_keys=True) + "\n").encode("utf-8")


def _relative_city_file(repo_root: Path, city_id: str, path: Path) -> str:
    root = repo_root.resolve()
    city_root = (root / "data" / "cities" / city_id).resolve()
    resolved = path.resolve()
    if city_root not in resolved.parents:
        raise ValueError(f"Boundary review artifacts must remain inside data/cities/{city_id}.")
    return resolved.relative_to(root).as_posix()


@dataclass(frozen=True)
class BoundaryReviewPackage:
    city_id: str
    derived_path: str
    report_path: str
    promotion_path: str
    derived_geojson: dict[str, object]
    candidate_report: dict[str, object]
    promotion_record: dict[str, object]


def prepare_boundary_review_package_from_receipt(
    repo_root: Path,
    city_id: str,
    receipt_path: Path,
    *,
    authority: str,
    dataset_version: str,
    crosscheck_url: str,
    crosschecked_at: str,
    expected_area_km2: float,
    area_tolerance_pct: float = 5.0,
    reviewer: str = "unassigned",
    repair_invalid: bool = False,
) -> BoundaryReviewPackage:
    """Prepare review from a validated immutable-source receipt."""
    from .source_acquisition import load_valid_source_receipt

    key = normalize_city_key(city_id)
    receipt = load_valid_source_receipt(repo_root, receipt_path)
    if normalize_city_key(str(receipt["cityId"])) != key:
        raise ValueError("Source receipt cityId must match the boundary review city.")
    package = prepare_boundary_review_package(
        repo_root,
        key,
        repo_root / str(receipt["artifact"]),
        source_url=str(receipt["sourceUrl"]),
        publisher=str(receipt["publisher"]),
        reuse_terms=str(receipt["reuseTerms"]),
        retrieved_at=str(receipt["retrievedAt"]),
        authority=authority,
        dataset_version=dataset_version,
        crosscheck_url=crosscheck_url,
        crosschecked_at=crosschecked_at,
        expected_area_km2=expected_area_km2,
        area_tolerance_pct=area_tolerance_pct,
        reviewer=reviewer,
        repair_invalid=repair_invalid,
    )
    package.promotion_record["source"]["sourceReceipt"] = receipt_path.resolve().relative_to(repo_root.resolve()).as_posix()
    package.promotion_record["source"]["reuseEvidenceUrl"] = receipt["reuseEvidenceUrl"]
    return package


def prepare_boundary_review_package(
    repo_root: Path,
    city_id: str,
    source_path: Path,
    *,
    source_url: str,
    publisher: str,
    reuse_terms: str,
    retrieved_at: str,
    authority: str,
    dataset_version: str,
    crosscheck_url: str,
    crosschecked_at: str,
    expected_area_km2: float,
    area_tolerance_pct: float = 5.0,
    reviewer: str = "unassigned",
    repair_invalid: bool = False,
) -> BoundaryReviewPackage:
    """Prepare deterministic candidate, report, and pending-review records."""
    key = normalize_city_key(city_id)
    if expected_area_km2 <= 0:
        raise ValueError("expected_area_km2 must be greater than zero.")
    if not 0 < area_tolerance_pct <= 100:
        raise ValueError("area_tolerance_pct must be greater than zero and no more than 100.")
    for label, value in {"source_url": source_url, "crosscheck_url": crosscheck_url}.items():
        parsed = urlparse(value)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError(f"{label} must be an HTTPS URL.")
    for label, value in {
        "source_url": source_url,
        "publisher": publisher,
        "reuse_terms": reuse_terms,
        "authority": authority,
        "dataset_version": dataset_version,
        "crosscheck_url": crosscheck_url,
        "reviewer": reviewer,
    }.items():
        if not value.strip():
            raise ValueError(f"{label} must be non-empty.")
    for label, value in {"retrieved_at": retrieved_at, "crosschecked_at": crosschecked_at}.items():
        try:
            date.fromisoformat(value)
        except ValueError as exc:
            raise ValueError(f"{label} must be an ISO date.") from exc

    source_relative = _relative_city_file(repo_root, key, source_path)
    jurisdiction = jurisdiction_contract(repo_root, key)
    selected = jurisdiction.get("selected") if isinstance(jurisdiction, dict) else None
    if not isinstance(jurisdiction, dict) or jurisdiction.get("status") != "ready" or not isinstance(selected, dict):
        raise ValueError("A ready jurisdiction decision is required before preparing boundary review.")

    report, geojson = inspect_boundary_candidate(
        repo_root,
        key,
        source_path,
        expected_area_km2=expected_area_km2,
        area_tolerance_pct=area_tolerance_pct,
        repair_invalid=repair_invalid,
    )
    if report.get("valid") is not True or geojson is None:
        detail = "; ".join(str(item) for item in report.get("errors", []))
        raise ValueError(f"Boundary candidate failed quarantine validation: {detail}")

    stem = source_path.stem.replace(" ", "-").lower()
    derived_path = f"data/cities/{key}/boundary/candidates/{stem}.candidate.geojson"
    report_path = f"data/cities/{key}/metadata/boundary_candidate_report.json"
    promotion_path = f"data/cities/{key}/metadata/boundary_promotion.json"
    derived_bytes = canonical_json_bytes(geojson)
    source_digest = sha256(source_path.read_bytes()).hexdigest()

    candidate_report = dict(report)
    candidate_report["sourceFile"] = source_relative
    candidate_report["candidateGeojsonArtifact"] = derived_path
    repair_applied = report.get("repairApplied") is True
    transformation_method = (
        "KML polygon coordinates converted to GeoJSON; invalid topology repaired with "
        "shapely.make_valid polygonal extraction without simplification"
        if repair_applied else
        "Polygon coordinates converted to canonical GeoJSON without simplification"
    )
    promotion_record: dict[str, object] = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "review_required",
        "blockingReasons": [],
        "source": {
            "sourceUrl": source_url,
            "publisher": publisher,
            "licenseOrReuseTerms": reuse_terms,
            "retrievedAt": retrieved_at,
            "artifact": source_relative,
            "sha256": source_digest,
        },
        "jurisdiction": {
            "id": selected["id"],
            "type": selected["type"],
            "authority": authority,
            "notificationOrDatasetVersion": dataset_version,
            "authoritativeCrosscheckUrl": crosscheck_url,
            "crosscheckResult": "matched",
            "crosscheckedAt": crosschecked_at,
        },
        "transformation": {
            "sourceCrs": "EPSG:4326",
            "targetCrs": "EPSG:4326",
            "method": transformation_method,
            "derivedArtifact": derived_path,
            "derivedSha256": sha256(derived_bytes).hexdigest(),
        },
        "validation": {
            "candidateReport": report_path,
            "areaCheck": "passed",
            "topologyCheck": "passed",
            "sourceTopologyValid": report.get("sourceTopologyValid"),
            "repairApplied": repair_applied,
            "repairDetails": report.get("repairs", []),
            "boundsCheck": "passed",
        },
        "reviews": [
            {"type": review_type, "decision": "pending", "reviewer": reviewer}
            for review_type in ("jurisdiction_scope", "reuse_terms", "geometry_qa")
        ],
    }
    return BoundaryReviewPackage(
        city_id=key,
        derived_path=derived_path,
        report_path=report_path,
        promotion_path=promotion_path,
        derived_geojson=geojson,
        candidate_report=candidate_report,
        promotion_record=promotion_record,
    )
