#!/usr/bin/env python3
"""Validate non-promoted component-wise overlay candidates for one city."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from shapely.geometry import shape
from shapely.ops import unary_union


def _load_feature_collection(path: Path) -> dict[str, object]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(payload, dict) or payload.get("type") != "FeatureCollection":
        raise ValueError(f"{path}: expected a GeoJSON FeatureCollection")
    features = payload.get("features")
    if not isinstance(features, list) or not features:
        raise ValueError(f"{path}: feature collection is empty")
    return payload


def validate_candidates(city_id: str, candidate_dir: Path, boundary_path: Path) -> dict[str, object]:
    errors: list[str] = []
    metadata_path = candidate_dir / "overlay_candidate_metadata.json"
    try:
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": city_id, "valid": False, "errors": [f"Invalid candidate metadata: {exc}"]}

    if metadata.get("cityId") != city_id:
        errors.append("Candidate metadata cityId does not match the requested city.")
    if metadata.get("status") != "componentwise_candidate_not_promoted":
        errors.append("Candidate metadata must retain the non-promoted status.")
    if metadata.get("outputsPromoted") is not False:
        errors.append("Candidate metadata must set outputsPromoted=false.")

    try:
        boundary_payload = _load_feature_collection(boundary_path)
        boundary = unary_union([
            shape(feature["geometry"])
            for feature in boundary_payload["features"]
            if isinstance(feature, dict) and feature.get("geometry")
        ])
    except (KeyError, OSError, ValueError, TypeError) as exc:
        return {"cityId": city_id, "valid": False, "errors": [f"Invalid boundary: {exc}"]}

    required_files = {
        "heatmap": ("heatmap_candidate.geojson", ("temperatureC",)),
        "cooling": ("cooling_candidate.geojson", ("coolingAccessScore",)),
        "cheeger": ("cheeger_candidate.geojson", ("priority", "cheegerPriority", "lambda2", "cheegerConductance")),
        "action": ("action_readiness_candidate.geojson", ("street_intervention_signal",)),
    }
    feature_counts: dict[str, int] = {}
    for kind, (filename, numeric_fields) in required_files.items():
        path = candidate_dir / filename
        try:
            payload = _load_feature_collection(path)
        except (OSError, ValueError) as exc:
            errors.append(str(exc))
            continue
        features = payload["features"]
        feature_counts[kind] = len(features)
        for index, feature in enumerate(features):
            if not isinstance(feature, dict) or not feature.get("geometry"):
                errors.append(f"{kind}[{index}]: missing geometry")
                continue
            props = feature.get("properties")
            if not isinstance(props, dict):
                errors.append(f"{kind}[{index}]: missing properties")
                continue
            if props.get("citywide") is not False:
                errors.append(f"{kind}[{index}]: citywide must be false")
            if not isinstance(props.get("componentId"), str) or not isinstance(props.get("spectralComponentId"), str):
                errors.append(f"{kind}[{index}]: component identifiers are required")
            expected_truth = {"observed", "observed_derived_candidate"} if kind == "heatmap" else {"derived", "derived_candidate", "observed_derived_candidate"}
            if props.get("truthStatus") not in expected_truth:
                errors.append(f"{kind}[{index}]: truthStatus must be one of {sorted(expected_truth)}")
            for field in numeric_fields:
                if not isinstance(props.get(field), (int, float)):
                    errors.append(f"{kind}[{index}]: {field} must be numeric")
            try:
                geometry = shape(feature["geometry"])
                if geometry.is_empty or not geometry.is_valid:
                    errors.append(f"{kind}[{index}]: geometry is empty or invalid")
                # Candidate cells are clipped before serialization. Use the
                # actual outside area with a tiny floating-point tolerance;
                # exact covers() rejects boundary-touching polygons even when
                # their difference has zero area.
                outside_area = geometry.difference(boundary).area
                if outside_area > max(1e-12, geometry.area * 1e-9):
                    errors.append(f"{kind}[{index}]: geometry extends beyond the municipal boundary")
            except (TypeError, ValueError):
                errors.append(f"{kind}[{index}]: geometry cannot be parsed")

    if feature_counts.get("heatmap") != feature_counts.get("cooling"):
        errors.append("Heatmap and cooling candidate feature counts must be aligned.")
    return {"cityId": city_id, "valid": not errors, "errors": errors, "featureCounts": feature_counts, "status": metadata.get("status"), "outputsPromoted": metadata.get("outputsPromoted")}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--candidate-dir", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    args = parser.parse_args()
    report = validate_candidates(args.city_id, args.candidate_dir, args.boundary)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
