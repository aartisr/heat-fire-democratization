"""Checksum-bound spatial comparison for quarantined boundary evidence.

Agreement between two files is useful review evidence, not proof of legal scope.
This module therefore emits measurements only and never records a review
decision, changes promotion state, or registers geometry.
"""

from __future__ import annotations

from datetime import date
import json
from pathlib import Path

from pyproj import Transformer
from shapely import transform as transform_geometry
from shapely.geometry import shape
from shapely.ops import unary_union

from .boundary_candidate import inspect_boundary_candidate
from .cities import normalize_city_key
from .source_acquisition import load_valid_source_receipt


def _union(payload: dict[str, object]):
    features = payload.get("features")
    if not isinstance(features, list) or not features:
        raise ValueError("Cross-check geometry must contain at least one feature.")
    return unary_union([shape(feature["geometry"]) for feature in features])


def _bounded_ratio(numerator: float, denominator: float) -> float:
    if denominator <= 0:
        return 0.0
    return min(1.0, max(0.0, numerator / denominator))


def _polygons(geometry) -> list[object]:
    if geometry.geom_type == "Polygon":
        return [geometry]
    if geometry.geom_type == "MultiPolygon":
        return list(geometry.geoms)
    return []


def _outer_boundary(geometry):
    return unary_union([polygon.exterior for polygon in _polygons(geometry)])


def build_boundary_crosscheck(
    repo_root: Path,
    city_id: str,
    candidate_receipt_path: Path,
    reference_receipt_path: Path,
    *,
    compared_at: str,
) -> dict[str, object]:
    """Compare two immutable polygon sources after explicit review-only repair."""
    key = normalize_city_key(city_id)
    try:
        date.fromisoformat(compared_at)
    except ValueError as exc:
        raise ValueError("compared_at must be an ISO date.") from exc

    candidate_receipt = load_valid_source_receipt(repo_root, candidate_receipt_path)
    reference_receipt = load_valid_source_receipt(repo_root, reference_receipt_path)
    for label, receipt in (("candidate", candidate_receipt), ("reference", reference_receipt)):
        if normalize_city_key(str(receipt["cityId"])) != key:
            raise ValueError(f"{label} receipt cityId must match the cross-check city.")

    candidate_path = repo_root / str(candidate_receipt["artifact"])
    reference_path = repo_root / str(reference_receipt["artifact"])
    candidate_report, candidate_geojson = inspect_boundary_candidate(
        repo_root, key, candidate_path, repair_invalid=True,
    )
    reference_report, reference_geojson = inspect_boundary_candidate(
        repo_root, key, reference_path, repair_invalid=True,
    )
    for label, report, geojson in (
        ("candidate", candidate_report, candidate_geojson),
        ("reference", reference_report, reference_geojson),
    ):
        if report.get("valid") is not True or geojson is None:
            raise ValueError(f"{label} geometry failed quarantine inspection: {report.get('errors', [])}")

    candidate = _union(candidate_geojson)
    reference = _union(reference_geojson)
    equal_area = Transformer.from_crs("EPSG:4326", "EPSG:6933", always_xy=True)
    local_metric = Transformer.from_crs("EPSG:4326", "EPSG:32643", always_xy=True)
    candidate_area_geometry = transform_geometry(
        candidate, equal_area.transform, interleaved=False,
    )
    reference_area_geometry = transform_geometry(
        reference, equal_area.transform, interleaved=False,
    )
    intersection_area = candidate_area_geometry.intersection(reference_area_geometry).area
    union_area = candidate_area_geometry.union(reference_area_geometry).area
    candidate_area = candidate_area_geometry.area
    reference_area = reference_area_geometry.area
    candidate_only = max(0.0, candidate_area - intersection_area)
    reference_only = max(0.0, reference_area - intersection_area)
    candidate_metric = transform_geometry(candidate, local_metric.transform, interleaved=False)
    reference_metric = transform_geometry(reference, local_metric.transform, interleaved=False)
    candidate_interior_rings = [
        ring for polygon in _polygons(candidate_metric) for ring in polygon.interiors
    ]
    reference_interior_rings = [
        ring for polygon in _polygons(reference_metric) for ring in polygon.interiors
    ]

    def interior_area(rings: list[object]) -> float:
        from shapely.geometry import Polygon

        return sum(Polygon(ring).area for ring in rings)

    def km2(value: float) -> float:
        return round(value / 1_000_000, 6)

    return {
        "schemaVersion": 1,
        "cityId": key,
        "comparedAt": compared_at,
        "candidateOnly": True,
        "promotionAllowed": False,
        "reviewDecision": "pending",
        "interpretation": (
            "Spatial agreement is review evidence only. It does not establish legal scope, "
            "license sufficiency, source authority, or promotion eligibility."
        ),
        "candidate": {
            "sourceId": candidate_receipt["sourceId"],
            "receipt": candidate_receipt_path.resolve().relative_to(repo_root.resolve()).as_posix(),
            "artifact": candidate_receipt["artifact"],
            "sha256": candidate_receipt["sha256"],
            "featureCount": candidate_report["features"],
            "sourceTopologyValid": candidate_report["sourceTopologyValid"],
            "repairApplied": candidate_report["repairApplied"],
            "repairs": candidate_report["repairs"],
        },
        "reference": {
            "sourceId": reference_receipt["sourceId"],
            "receipt": reference_receipt_path.resolve().relative_to(repo_root.resolve()).as_posix(),
            "artifact": reference_receipt["artifact"],
            "sha256": reference_receipt["sha256"],
            "featureCount": reference_report["features"],
            "sourceTopologyValid": reference_report["sourceTopologyValid"],
            "repairApplied": reference_report["repairApplied"],
            "repairs": reference_report["repairs"],
        },
        "metrics": {
            "candidateAreaKm2": km2(candidate_area),
            "referenceAreaKm2": km2(reference_area),
            "intersectionAreaKm2": km2(intersection_area),
            "candidateOnlyAreaKm2": km2(candidate_only),
            "referenceOnlyAreaKm2": km2(reference_only),
            "symmetricDifferenceAreaKm2": km2(candidate_only + reference_only),
            "intersectionOverUnion": round(_bounded_ratio(intersection_area, union_area), 12),
            "candidateCoveredByReference": round(
                _bounded_ratio(intersection_area, candidate_area), 12,
            ),
            "referenceCoveredByCandidate": round(
                _bounded_ratio(intersection_area, reference_area), 12,
            ),
            "geometryHausdorffDistanceMeters": round(
                candidate_metric.hausdorff_distance(reference_metric), 3,
            ),
            "outerBoundaryHausdorffDistanceMeters": round(
                _outer_boundary(candidate_metric).hausdorff_distance(
                    _outer_boundary(reference_metric)
                ),
                3,
            ),
            "candidateInteriorRingCount": len(candidate_interior_rings),
            "referenceInteriorRingCount": len(reference_interior_rings),
            "candidateInteriorRingLengthKm": round(
                sum(ring.length for ring in candidate_interior_rings) / 1000,
                6,
            ),
            "referenceInteriorRingLengthKm": round(
                sum(ring.length for ring in reference_interior_rings) / 1000,
                6,
            ),
            "candidateInteriorRingAreaM2": round(interior_area(candidate_interior_rings), 3),
            "referenceInteriorRingAreaM2": round(interior_area(reference_interior_rings), 3),
        },
    }


def validate_boundary_crosscheck(
    repo_root: Path,
    city_id: str,
    report_path: Path,
    *,
    candidate_sha256: str | None = None,
) -> dict[str, object]:
    """Verify report structure, receipts, hashes, and deterministic recomputation."""
    key = normalize_city_key(city_id)
    errors: list[str] = []
    try:
        payload = json.loads(report_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {"valid": False, "errors": [f"Cross-check report is unreadable: {exc}"]}
    if not isinstance(payload, dict):
        return {"valid": False, "errors": ["Cross-check report must be a JSON object."]}
    for field, expected in (
        ("schemaVersion", 1), ("cityId", key), ("candidateOnly", True),
        ("promotionAllowed", False), ("reviewDecision", "pending"),
    ):
        if payload.get(field) != expected:
            errors.append(f"{field} must equal {expected!r}.")
    candidate = payload.get("candidate")
    reference = payload.get("reference")
    if not isinstance(candidate, dict) or not isinstance(reference, dict):
        errors.append("candidate and reference must be objects.")
    else:
        if candidate_sha256 is not None and candidate.get("sha256") != candidate_sha256:
            errors.append("candidate.sha256 must match the boundary promotion source hash.")
        try:
            candidate_receipt = repo_root / str(candidate["receipt"])
            reference_receipt = repo_root / str(reference["receipt"])
            rebuilt = build_boundary_crosscheck(
                repo_root, key, candidate_receipt, reference_receipt,
                compared_at=str(payload.get("comparedAt")),
            )
        except (KeyError, TypeError, ValueError) as exc:
            errors.append(f"Cross-check receipts or geometry are invalid: {exc}")
        else:
            if rebuilt != payload:
                errors.append("Cross-check report does not match deterministic recomputation.")
    return {"valid": not errors, "errors": errors, "cityId": key}
