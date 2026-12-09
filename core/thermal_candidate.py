"""Fail-closed validation for non-promoted city thermal candidates."""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path

import numpy as np

from .cities import normalize_city_key


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def validate_thermal_candidate(repo_root: Path, city_id: str, metadata_path: Path) -> dict[str, object]:
    key = normalize_city_key(city_id)
    root = repo_root.resolve()
    city_root = (root / "data" / "cities" / key).resolve()
    candidate_root = (city_root / "thermal" / "candidates").resolve()
    path = metadata_path.resolve()
    errors: list[str] = []
    if not path.is_file() or candidate_root not in path.parents:
        return {"cityId": key, "valid": False, "errors": ["Candidate metadata must exist inside the city thermal/candidates directory."]}
    try:
        metadata = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {"cityId": key, "valid": False, "errors": [f"Candidate metadata is unreadable: {exc}"]}

    if metadata.get("cityId") != key:
        errors.append("Candidate cityId does not match the requested city.")
    if metadata.get("outputsPromoted") is not False or metadata.get("promotionStatus") != "candidate_not_promoted":
        errors.append("Candidate must remain explicitly non-promoted.")
    if metadata.get("truthStatus") != "observed" or metadata.get("units") != "degrees Celsius":
        errors.append("Candidate must declare observed land-surface temperature in degrees Celsius.")

    approval = metadata.get("processingApproval") if isinstance(metadata.get("processingApproval"), dict) else {}
    plan_rel = approval.get("plan")
    plan_path = (root / plan_rel).resolve() if isinstance(plan_rel, str) else None
    if plan_path is None or not plan_path.is_file() or city_root not in plan_path.parents:
        errors.append("Candidate processing approval plan is missing or outside the city package.")
    elif _digest(plan_path) != approval.get("planSha256"):
        errors.append("Candidate processing approval plan hash is stale.")
    else:
        plan = json.loads(plan_path.read_text(encoding="utf-8"))
        review = plan.get("processingReview", {})
        if plan.get("status") != "processing_approved" or review.get("selectedSceneId") != metadata.get("sceneId"):
            errors.append("Candidate scene is not the currently approved processing scene.")
        if review.get("sceneQaSha256") != approval.get("sceneQaSha256"):
            errors.append("Candidate is not bound to the approved scene QA report.")

    arrays: dict[str, np.ndarray] = {}
    for field, hash_field in (("arrayPath", "arraySha256"), ("validMaskPath", "validMaskSha256")):
        relative = metadata.get(field)
        artifact = (root / relative).resolve() if isinstance(relative, str) else None
        if artifact is None or not artifact.is_file() or candidate_root not in artifact.parents:
            errors.append(f"{field} must resolve inside the city candidate directory.")
            continue
        if _digest(artifact) != metadata.get(hash_field):
            errors.append(f"{hash_field} does not match {field}.")
            continue
        arrays[field] = np.load(artifact, mmap_mode="r")

    temperature = arrays.get("arrayPath")
    valid_mask = arrays.get("validMaskPath")
    if temperature is not None and valid_mask is not None:
        if temperature.ndim != 2 or temperature.shape != valid_mask.shape:
            errors.append("Candidate temperature and validity arrays must be aligned 2D grids.")
        else:
            finite = np.isfinite(temperature)
            if not np.array_equal(finite, np.asarray(valid_mask, dtype=bool)):
                errors.append("Validity mask does not exactly match finite temperature pixels.")
            values = np.asarray(temperature[finite], dtype=np.float32)
            if not values.size or float(values.min()) <= -80 or float(values.max()) >= 80:
                errors.append("Candidate has no plausible finite land-surface temperatures.")
            if int(finite.sum()) != metadata.get("validPixelCount"):
                errors.append("Candidate validPixelCount does not match the array.")
    boundary_pixels = metadata.get("boundaryPixelCount")
    boundary_fraction = metadata.get("coverageFractionWithinBoundary")
    if not isinstance(boundary_pixels, int) or boundary_pixels <= 0 or not isinstance(boundary_fraction, (int, float)) or not 0 < boundary_fraction <= 1:
        errors.append("Candidate must report valid within-boundary coverage.")

    return {
        "cityId": key,
        "valid": not errors,
        "sceneId": metadata.get("sceneId"),
        "coverageFractionWithinBoundary": boundary_fraction,
        "errors": errors,
    }
