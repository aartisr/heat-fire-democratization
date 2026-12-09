"""Non-promoted comparison contract for independent thermal sensors."""

from __future__ import annotations

from datetime import datetime
import json
from pathlib import Path
from typing import Any

import numpy as np
from rasterio.enums import Resampling
from rasterio.transform import Affine
from rasterio.warp import reproject

from .cities import normalize_city_key
from .ecostress_acquisition import file_sha256


MINIMUM_ALIGNED_PIXELS = 10_000
MINIMUM_INDEPENDENT_COVERAGE = 0.80


def _timestamp(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _load_scoped_metadata(repo_root: Path, city_root: Path, path: Path) -> tuple[dict[str, Any], Path]:
    resolved = path.resolve()
    if not resolved.is_file() or city_root not in resolved.parents:
        raise ValueError("Thermal metadata must exist inside the selected city directory.")
    payload = json.loads(resolved.read_text(encoding="utf-8"))
    if not isinstance(payload, dict):
        raise ValueError("Thermal metadata must be a JSON object.")
    return payload, resolved


def _array(repo_root: Path, city_root: Path, metadata: dict[str, Any]) -> tuple[np.ndarray, Path]:
    value = metadata.get("arrayPath")
    if not isinstance(value, str):
        raise ValueError("Thermal metadata must declare arrayPath.")
    path = (repo_root / value).resolve()
    if not path.is_file() or city_root not in path.parents:
        raise ValueError("Thermal array must exist inside the selected city directory.")
    return np.load(path, mmap_mode="r"), path


def _captured_at(metadata: dict[str, Any]) -> str:
    value = metadata.get("capturedAt", metadata.get("captured_at"))
    if not isinstance(value, str):
        raise ValueError("Thermal metadata must declare capturedAt.")
    _timestamp(value)
    return value


def compare_independent_sensors(
    repo_root: Path,
    city_id: str,
    *,
    reference_metadata: list[Path],
    independent_metadata: list[Path],
    output_path: Path,
) -> dict[str, Any]:
    """Compare source-aligned anomalies without fusing or correcting sensors."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = (root / "data" / "cities" / key).resolve()
    references = [_load_scoped_metadata(root, city_root, path) for path in reference_metadata]
    independents = [_load_scoped_metadata(root, city_root, path) for path in independent_metadata]
    if not references or not independents:
        raise ValueError("At least one reference and one independent observation are required.")

    comparisons: list[dict[str, Any]] = []
    for independent, independent_path in independents:
        if independent.get("cityId") != key or independent.get("sensor") != "ECOSTRESS":
            raise ValueError("Independent metadata must be a matching-city ECOSTRESS candidate.")
        if independent.get("outputsPromoted") is not False:
            raise ValueError("Independent candidates must remain non-promoted.")
        coverage = independent.get("coverageFraction")
        if not isinstance(coverage, (int, float)):
            raise ValueError("Independent metadata must declare numeric boundary coverage.")
        independent_values, independent_array_path = _array(root, city_root, independent)
        independent_time = _captured_at(independent)
        for reference, reference_path in references:
            if reference.get("cityId") != key:
                raise ValueError("Reference metadata cityId does not match the selected city.")
            reference_values, reference_array_path = _array(root, city_root, reference)
            reference_time = _captured_at(reference)
            aligned = np.full(reference_values.shape, np.nan, dtype=np.float32)
            reproject(
                source=independent_values,
                destination=aligned,
                src_transform=Affine(*independent["transform_wgs84"]),
                src_crs=independent["crs"],
                dst_transform=Affine(*reference["transform_wgs84"]),
                dst_crs=reference["crs"],
                src_nodata=np.nan,
                dst_nodata=np.nan,
                resampling=Resampling.bilinear,
            )
            overlap = np.isfinite(reference_values) & np.isfinite(aligned)
            count = int(overlap.sum())
            if count:
                first = np.asarray(reference_values[overlap], dtype=np.float64)
                second = np.asarray(aligned[overlap], dtype=np.float64)
                first_anomaly = first - np.median(first)
                second_anomaly = second - np.median(second)
                correlation = float(np.corrcoef(first_anomaly, second_anomaly)[0, 1]) if count > 1 else None
                first_hot = first_anomaly >= np.quantile(first_anomaly, 0.80)
                second_hot = second_anomaly >= np.quantile(second_anomaly, 0.80)
                union = np.count_nonzero(first_hot | second_hot)
                jaccard = float(np.count_nonzero(first_hot & second_hot) / union) if union else None
                mean_difference = float(np.mean(second - first))
                median_difference = float(np.median(second - first))
            else:
                correlation = jaccard = mean_difference = median_difference = None
            sufficient = count >= MINIMUM_ALIGNED_PIXELS and coverage >= MINIMUM_INDEPENDENT_COVERAGE
            comparisons.append({
                "referenceCapturedAt": reference_time,
                "independentCapturedAt": independent_time,
                "absoluteTimeDifferenceHours": round(abs((_timestamp(independent_time) - _timestamp(reference_time)).total_seconds()) / 3600, 3),
                "referenceMetadata": str(reference_path.relative_to(root)),
                "referenceMetadataSha256": file_sha256(reference_path),
                "referenceArray": str(reference_array_path.relative_to(root)),
                "referenceArraySha256": file_sha256(reference_array_path),
                "independentMetadata": str(independent_path.relative_to(root)),
                "independentMetadataSha256": file_sha256(independent_path),
                "independentArray": str(independent_array_path.relative_to(root)),
                "independentArraySha256": file_sha256(independent_array_path),
                "independentBoundaryCoverageFraction": coverage,
                "alignedValidPixelCount": count,
                "medianCenteredSpatialPearsonCorrelation": correlation,
                "relativeTopQuintileHotspotJaccard": jaccard,
                "independentMinusReferenceMeanC": mean_difference,
                "independentMinusReferenceMedianC": median_difference,
                "dataSufficientForReview": sufficient,
            })

    all_sufficient = all(item["dataSufficientForReview"] for item in comparisons)
    report = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "independent_sensor_review_required" if all_sufficient else "independent_sensor_data_insufficient",
        "validationType": "independent_sensor_spatial_anomaly_comparison",
        "comparisonCount": len(comparisons),
        "comparisons": comparisons,
        "thresholds": {
            "minimumAlignedValidPixels": MINIMUM_ALIGNED_PIXELS,
            "minimumIndependentBoundaryCoverageFraction": MINIMUM_INDEPENDENT_COVERAGE,
        },
        "independentSensor": True,
        "outputsPromoted": False,
        "automaticPromotionEligible": False,
        "limitations": [
            "Acquisitions differ in date, local time, sensor response, and spatial resolution.",
            "Temperature offsets are reported but never applied as automatic corrections.",
            "Hotspots are relative within each aligned acquisition, not fixed hazard thresholds.",
            "This report requires technical and local/domain review and cannot release spectral, priority, action, or scenario layers.",
        ],
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def validate_independent_sensor_comparison(
    repo_root: Path, city_id: str, report_path: Path | None = None,
) -> dict[str, Any]:
    """Revalidate linked bytes and the non-promotion state of a comparison."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = (root / "data" / "cities" / key).resolve()
    path = (report_path or city_root / "metadata" / "independent_sensor_comparison.json").resolve()
    if not path.is_file():
        return {"cityId": key, "valid": True, "status": "not_started", "reviewEligible": False, "errors": []}
    errors: list[str] = []
    if city_root not in path.parents:
        errors.append("Comparison report must remain inside the selected city directory.")
    try:
        report = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": key, "valid": False, "status": "invalid", "reviewEligible": False, "errors": [str(exc)]}
    if report.get("schemaVersion") != 1 or report.get("cityId") != key:
        errors.append("Comparison report identity or schema is invalid.")
    if report.get("validationType") != "independent_sensor_spatial_anomaly_comparison":
        errors.append("Comparison validationType is invalid.")
    if report.get("independentSensor") is not True:
        errors.append("Comparison must explicitly identify an independent sensor.")
    if report.get("outputsPromoted") is not False or report.get("automaticPromotionEligible") is not False:
        errors.append("Independent comparison must remain non-promoted and ineligible for automatic promotion.")
    comparisons = report.get("comparisons")
    if not isinstance(comparisons, list) or not comparisons:
        errors.append("Comparison report must contain at least one comparison.")
        comparisons = []
    if report.get("comparisonCount") != len(comparisons):
        errors.append("comparisonCount does not match the comparison array.")
    all_sufficient = True
    for index, comparison in enumerate(comparisons):
        if not isinstance(comparison, dict):
            errors.append(f"comparisons[{index}] must be an object.")
            all_sufficient = False
            continue
        for path_field, digest_field in (
            ("referenceMetadata", "referenceMetadataSha256"),
            ("referenceArray", "referenceArraySha256"),
            ("independentMetadata", "independentMetadataSha256"),
            ("independentArray", "independentArraySha256"),
        ):
            value = comparison.get(path_field)
            linked = (root / value).resolve() if isinstance(value, str) else None
            if linked is None or not linked.is_file() or city_root not in linked.parents:
                errors.append(f"comparisons[{index}].{path_field} is missing or out of scope.")
            elif file_sha256(linked) != comparison.get(digest_field):
                errors.append(f"comparisons[{index}].{path_field} checksum has drifted.")
        count = comparison.get("alignedValidPixelCount")
        coverage = comparison.get("independentBoundaryCoverageFraction")
        sufficient = (
            isinstance(count, int) and count >= MINIMUM_ALIGNED_PIXELS
            and isinstance(coverage, (int, float)) and coverage >= MINIMUM_INDEPENDENT_COVERAGE
        )
        if comparison.get("dataSufficientForReview") is not sufficient:
            errors.append(f"comparisons[{index}] data-sufficiency decision has drifted.")
        all_sufficient = all_sufficient and sufficient
    expected_status = "independent_sensor_review_required" if all_sufficient and comparisons else "independent_sensor_data_insufficient"
    if report.get("status") != expected_status:
        errors.append("Comparison status does not match current data sufficiency.")
    return {
        "cityId": key,
        "valid": not errors,
        "status": report.get("status"),
        "reviewEligible": not errors and all_sufficient and bool(comparisons),
        "comparisonCount": len(comparisons),
        "errors": errors,
    }
