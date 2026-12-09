"""Hash-bound contract for non-promoted thermal replication evidence."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
from pathlib import Path
from typing import Any

import numpy as np
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import reproject

from .cities import normalize_city_key


MINIMUM_REPLICATION_COVERAGE = 0.80
MINIMUM_OVERLAP_PIXELS = 10_000
MINIMUM_SPATIAL_CORRELATION = 0.50
MINIMUM_HOTSPOT_JACCARD = 0.30


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _inside(path: Path, parent: Path) -> bool:
    return path == parent or parent in path.parents


def _resolve_scoped(root: Path, city_root: Path, relative: object) -> Path | None:
    if not isinstance(relative, str) or not relative:
        return None
    path = (root / relative).resolve()
    return path if _inside(path, city_root) else None


def validate_thermal_replication_plan(repo_root: Path, city_id: str) -> dict[str, Any]:
    """Validate a temporal replication plan without granting release eligibility."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = (root / "data" / "cities" / key).resolve()
    plan_path = city_root / "metadata" / "thermal_replication_plan.json"
    errors: list[str] = []
    try:
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": key, "valid": False, "processingEligible": False, "errors": [f"Replication plan is unreadable: {exc}"]}

    if plan.get("schemaVersion") != 1 or plan.get("cityId") != key:
        errors.append("Replication plan identity or schema is invalid.")
    if plan.get("status") != "processing_approved":
        errors.append("Replication processing has not been approved.")
    if plan.get("validationType") != "same_sensor_temporal_replication":
        errors.append("Replication type must explicitly remain same-sensor temporal replication.")
    if plan.get("outputsPromoted") is not False:
        errors.append("Replication outputs must remain non-promoted.")
    if not str(plan.get("reviewer", "")).strip():
        errors.append("Replication approval requires a named reviewer.")
    try:
        date.fromisoformat(str(plan.get("reviewedAt", "")))
    except ValueError:
        errors.append("Replication approval requires an ISO review date.")

    promotion_path = _resolve_scoped(root, city_root, plan.get("primaryPromotion"))
    qa_path = _resolve_scoped(root, city_root, plan.get("sceneQaReport"))
    promotion: dict[str, Any] = {}
    qa: dict[str, Any] = {}
    for label, path, expected_hash in (
        ("Primary promotion", promotion_path, plan.get("primaryPromotionSha256")),
        ("Scene QA report", qa_path, plan.get("sceneQaReportSha256")),
    ):
        if path is None or not path.is_file():
            errors.append(f"{label} is missing or outside the city root.")
        elif _digest(path) != expected_hash:
            errors.append(f"{label} checksum has drifted.")
    if promotion_path and promotion_path.is_file():
        promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    if qa_path and qa_path.is_file():
        qa = json.loads(qa_path.read_text(encoding="utf-8"))

    primary_scene = None
    candidate_path = _resolve_scoped(root, city_root, promotion.get("candidateMetadata"))
    if candidate_path and candidate_path.is_file():
        primary_scene = json.loads(candidate_path.read_text(encoding="utf-8")).get("sceneId")
    else:
        errors.append("Primary promoted candidate metadata is unavailable or outside the city root.")

    selected = plan.get("selectedCandidate") if isinstance(plan.get("selectedCandidate"), dict) else {}
    scene_id = selected.get("sceneId")
    qa_scene = next((row for row in qa.get("scenes", []) if row.get("sceneId") == scene_id), None)
    if not scene_id or scene_id == primary_scene:
        errors.append("Replication candidate must differ from the promoted primary scene.")
    if not qa_scene:
        errors.append("Replication candidate is absent from the checksum-bound QA report.")
    else:
        if qa_scene.get("qaRank") != selected.get("qaRank") or qa_scene.get("acquiredAt") != selected.get("acquiredAt"):
            errors.append("Replication candidate rank or acquisition time has drifted.")
        coverage = qa_scene.get("validFractionWithinBoundary")
        if not isinstance(coverage, (int, float)) or coverage < MINIMUM_REPLICATION_COVERAGE:
            errors.append("Replication candidate does not meet the generic boundary-coverage floor.")
        if coverage != selected.get("validFractionWithinBoundary"):
            errors.append("Replication candidate coverage has drifted.")
    if selected.get("independentSensor") is not False:
        errors.append("Same-sensor replication must not be labelled independent-sensor evidence.")

    return {
        "cityId": key,
        "valid": not errors,
        "processingEligible": not errors,
        "sceneId": scene_id,
        "validationType": plan.get("validationType"),
        "outputsPromoted": False,
        "errors": errors,
    }


def prepare_thermal_replication_plan(
    repo_root: Path,
    city_id: str,
    *,
    reviewer: str,
    reviewed_at: str,
) -> dict[str, Any]:
    """Select the highest-ranked qualifying scene distinct from the released scene."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = root / "data" / "cities" / key
    promotion_path = city_root / "metadata" / "thermal_promotion.json"
    qa_path = city_root / "thermal" / "qa" / "landsat_boundary_qa.json"
    output_path = city_root / "metadata" / "thermal_replication_plan.json"
    if output_path.exists():
        raise FileExistsError(f"Replication plan already exists: {output_path}")
    if not reviewer.strip():
        raise ValueError("reviewer must be non-empty.")
    date.fromisoformat(reviewed_at)
    promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    candidate_path = (root / promotion["candidateMetadata"]).resolve()
    primary_scene = json.loads(candidate_path.read_text(encoding="utf-8"))["sceneId"]
    qa = json.loads(qa_path.read_text(encoding="utf-8"))
    candidates = sorted(qa.get("scenes", []), key=lambda row: row.get("qaRank", 10**9))
    selected = next(
        (
            row for row in candidates
            if row.get("sceneId") != primary_scene
            and float(row.get("validFractionWithinBoundary", 0)) >= MINIMUM_REPLICATION_COVERAGE
        ),
        None,
    )
    if not selected:
        raise ValueError("No distinct QA-ranked scene meets the replication coverage contract.")
    payload = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "processing_approved",
        "validationType": "same_sensor_temporal_replication",
        "purpose": "Test temporal persistence against a different acquisition without changing released evidence.",
        "reviewer": reviewer,
        "reviewedAt": reviewed_at,
        "primaryPromotion": str(promotion_path.relative_to(root)),
        "primaryPromotionSha256": _digest(promotion_path),
        "sceneQaReport": str(qa_path.relative_to(root)),
        "sceneQaReportSha256": _digest(qa_path),
        "selectedCandidate": {
            "sceneId": selected["sceneId"],
            "qaRank": selected["qaRank"],
            "acquiredAt": selected["acquiredAt"],
            "validFractionWithinBoundary": selected["validFractionWithinBoundary"],
            "independentSensor": False,
        },
        "outputsPromoted": False,
        "limitations": [
            "This is same-product temporal replication, not independent-sensor validation.",
            "The replication output cannot replace or modify released thermal evidence.",
            "A separate independent source and accountable review are still required before graph-layer release.",
        ],
    }
    output_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    report = validate_thermal_replication_plan(root, key)
    if report.get("processingEligible") is not True:
        output_path.unlink(missing_ok=True)
        raise ValueError(f"Generated replication plan failed validation: {report['errors']}")
    return report


def compare_thermal_replication(
    repo_root: Path,
    city_id: str,
    *,
    replication_metadata: Path,
) -> dict[str, Any]:
    """Compare a QA-approved temporal replication against released evidence."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = (root / "data" / "cities" / key).resolve()
    gate = validate_thermal_replication_plan(root, key)
    if gate.get("processingEligible") is not True:
        raise ValueError(f"Replication plan is not processing-eligible: {gate['errors']}")
    plan_path = city_root / "metadata" / "thermal_replication_plan.json"
    promotion_path = city_root / "metadata" / "thermal_promotion.json"
    promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    primary_metadata_path = (root / promotion["candidateMetadata"]).resolve()
    replication_metadata = replication_metadata.resolve()
    if not _inside(replication_metadata, city_root) or not replication_metadata.is_file():
        raise ValueError("Replication metadata is missing or outside the selected city root.")
    primary = json.loads(primary_metadata_path.read_text(encoding="utf-8"))
    replication = json.loads(replication_metadata.read_text(encoding="utf-8"))
    approval = replication.get("processingApproval", {})
    if approval.get("planSha256") != _digest(plan_path) or approval.get("validationType") != "same_sensor_temporal_replication":
        raise ValueError("Replication output is not bound to the current approved plan.")
    if replication.get("sceneId") != gate.get("sceneId") or replication.get("outputsPromoted") is not False:
        raise ValueError("Replication output identity or non-promotion state is invalid.")

    primary_array_path = (root / primary["arrayPath"]).resolve()
    replication_array_path = (root / replication["arrayPath"]).resolve()
    for label, path, expected in (
        ("primary", primary_array_path, primary["arraySha256"]),
        ("replication", replication_array_path, replication["arraySha256"]),
    ):
        if not _inside(path, city_root) or not path.is_file() or _digest(path) != expected:
            raise ValueError(f"The {label} temperature array is missing, out of scope, or has drifted.")
    primary_array = np.load(primary_array_path)
    replication_array = np.load(replication_array_path)
    aligned = np.full(primary_array.shape, np.nan, dtype=np.float32)
    reproject(
        source=replication_array,
        destination=aligned,
        src_transform=Affine(*replication["transform_wgs84"]),
        src_crs=replication["crs"],
        dst_transform=Affine(*primary["transform_wgs84"]),
        dst_crs=primary["crs"],
        src_nodata=np.nan,
        dst_nodata=np.nan,
        resampling=Resampling.bilinear,
    )
    overlap = np.isfinite(primary_array) & np.isfinite(aligned)
    overlap_count = int(overlap.sum())
    if overlap_count < MINIMUM_OVERLAP_PIXELS:
        raise ValueError("Thermal replication has too few aligned valid pixels for comparison.")
    first = primary_array[overlap].astype(np.float64)
    second = aligned[overlap].astype(np.float64)
    correlation = float(np.corrcoef(first - first.mean(), second - second.mean())[0, 1])
    first_hot = first >= np.quantile(first, 0.80)
    second_hot = second >= np.quantile(second, 0.80)
    hotspot_jaccard = float(np.count_nonzero(first_hot & second_hot) / np.count_nonzero(first_hot | second_hot))
    passed = correlation >= MINIMUM_SPATIAL_CORRELATION and hotspot_jaccard >= MINIMUM_HOTSPOT_JACCARD
    report = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "temporal_replication_passed_pending_independent_sensor_review" if passed else "temporal_replication_review_required",
        "validationType": "same_sensor_temporal_replication",
        "primarySceneId": primary["sceneId"],
        "replicationSceneId": replication["sceneId"],
        "primaryMetadata": str(primary_metadata_path.relative_to(root)),
        "primaryMetadataSha256": _digest(primary_metadata_path),
        "replicationMetadata": str(replication_metadata.relative_to(root)),
        "replicationMetadataSha256": _digest(replication_metadata),
        "replicationPlan": str(plan_path.relative_to(root)),
        "replicationPlanSha256": _digest(plan_path),
        "metrics": {
            "alignedValidPixelCount": overlap_count,
            "spatialAnomalyPearsonCorrelation": correlation,
            "topQuintileHotspotJaccard": hotspot_jaccard,
            "primaryMeanTempC": float(first.mean()),
            "replicationMeanTempC": float(second.mean()),
        },
        "thresholds": {
            "minimumAlignedValidPixels": MINIMUM_OVERLAP_PIXELS,
            "minimumSpatialAnomalyPearsonCorrelation": MINIMUM_SPATIAL_CORRELATION,
            "minimumTopQuintileHotspotJaccard": MINIMUM_HOTSPOT_JACCARD,
        },
        "passed": passed,
        "independentSensor": False,
        "outputsPromoted": False,
        "limitations": [
            "This comparison tests temporal persistence within the Landsat product family, not independent-sensor agreement.",
            "Hotspot overlap is relative to each acquisition and does not establish a fixed temperature threshold.",
            "Passing this gate does not release spectral, priority, Action Readiness, or scenario layers.",
        ],
    }
    output_path = city_root / "metadata" / "thermal_replication_comparison.json"
    output_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report
