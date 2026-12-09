"""Accountable review contract for independent thermal-sensor evidence."""

from __future__ import annotations

from datetime import date, datetime, timezone
import json
import os
from pathlib import Path
import tempfile
from typing import Any

from shapely.geometry import shape
from shapely.ops import unary_union

from .cities import normalize_city_key, resolve_boundary_path
from .ecostress_acquisition import file_sha256
from .independent_sensor_comparison import validate_independent_sensor_comparison
from .thermal_weather_context import observation_context, resolve_power_context_receipt


REVIEW_GATES = (
    "technical_sensor_and_qa",
    "local_climate_interpretation",
    "release_scope_and_limitations",
)


def _path(repo_root: Path, city_id: str) -> Path:
    return repo_root / "data" / "cities" / city_id / "metadata" / "independent_sensor_review.json"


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


def _utc_hour(value: str) -> float:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)
    return parsed.hour + parsed.minute / 60 + parsed.second / 3600


def _solar_hour(value: str, longitude: float) -> float:
    return round((_utc_hour(value) + longitude / 15) % 24, 3)


def _daypart(hour: float) -> str:
    if hour < 8:
        return "early_morning"
    if hour < 12:
        return "late_morning"
    if hour < 15:
        return "early_afternoon"
    if hour < 18:
        return "late_afternoon"
    return "evening_or_night"


def _boundary_longitude(repo_root: Path, city_id: str) -> tuple[Path, float]:
    boundary = resolve_boundary_path(city_id, repo_root=repo_root)
    if boundary is None:
        raise ValueError("A registered city boundary is required for local-solar-time review.")
    payload = json.loads(boundary.read_text(encoding="utf-8"))
    geometries = (
        [shape(feature["geometry"]) for feature in payload.get("features", [])]
        if payload.get("type") == "FeatureCollection"
        else [shape(payload.get("geometry", payload))]
    )
    return boundary.resolve(), float(unary_union(geometries).centroid.x)


def build_independent_sensor_review(repo_root: Path, city_id: str) -> dict[str, Any]:
    """Build deterministic review evidence without recording human decisions."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    report_path = root / "data" / "cities" / key / "metadata" / "independent_sensor_comparison.json"
    validation = validate_independent_sensor_comparison(root, key, report_path)
    if validation.get("reviewEligible") is not True:
        raise ValueError(f"Independent comparison is not review-eligible: {validation.get('errors', [])}")
    report = json.loads(report_path.read_text(encoding="utf-8"))
    boundary_path, longitude = _boundary_longitude(root, key)
    observation_times = sorted({
        timestamp
        for item in report["comparisons"]
        for timestamp in (item["referenceCapturedAt"], item["independentCapturedAt"])
    })
    weather_receipt_path = resolve_power_context_receipt(root, key, observation_times)

    nearest: dict[str, dict[str, Any]] = {}
    for item in report["comparisons"]:
        independent_time = item["independentCapturedAt"]
        current = nearest.get(independent_time)
        if current is None or item["absoluteTimeDifferenceHours"] < current["absoluteTimeDifferenceHours"]:
            nearest[independent_time] = item

    findings: list[dict[str, Any]] = []
    for independent_time, comparison in sorted(nearest.items()):
        metadata_path = root / comparison["independentMetadata"]
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        source_fractions = [
            float(source["validFraction"])
            for source in metadata.get("sourceReports", [])
            if isinstance(source, dict) and isinstance(source.get("validFraction"), (int, float))
        ]
        independent_solar = _solar_hour(independent_time, longitude)
        reference_solar = _solar_hour(comparison["referenceCapturedAt"], longitude)
        correlation = comparison["medianCenteredSpatialPearsonCorrelation"]
        hotspot = comparison["relativeTopQuintileHotspotJaccard"]
        disagreement = correlation < 0.50 or hotspot < 0.30
        findings.append({
            "independentCapturedAt": independent_time,
            "nearestReferenceCapturedAt": comparison["referenceCapturedAt"],
            "absoluteTimeDifferenceHours": comparison["absoluteTimeDifferenceHours"],
            "boundaryCentroidLongitude": round(longitude, 6),
            "independentLocalSolarHour": independent_solar,
            "independentDaypart": _daypart(independent_solar),
            "referenceLocalSolarHour": reference_solar,
            "referenceDaypart": _daypart(reference_solar),
            "localSolarTimeSeparationHours": round(abs(independent_solar - reference_solar), 3),
            "boundaryCoverageFraction": comparison["independentBoundaryCoverageFraction"],
            "sourceTileValidFractionMin": min(source_fractions) if source_fractions else None,
            "sourceTileValidFractionMax": max(source_fractions) if source_fractions else None,
            "alignedValidPixelCount": comparison["alignedValidPixelCount"],
            "spatialCorrelation": correlation,
            "hotspotJaccard": hotspot,
            "rawMeanOffsetC": comparison["independentMinusReferenceMeanC"],
            "independentWeatherContext": observation_context(root, weather_receipt_path, independent_time),
            "referenceWeatherContext": observation_context(root, weather_receipt_path, comparison["referenceCapturedAt"]),
            "requiresDisagreementInvestigation": disagreement,
            "automatedInterpretation": (
                "Spatial anomalies and relative hotspots meet the diagnostic agreement markers; accountable review is still required."
                if not disagreement else
                "Spatial agreement is weak or hotspot overlap is low; acquisition time, QA distribution, weather context, and sensor response must be investigated before any release decision."
            ),
        })

    return {
        "schemaVersion": 1,
        "cityId": key,
        "status": "review_required",
        "truthStatus": "independent_sensor_review_not_released_evidence",
        "comparisonReport": str(report_path.relative_to(root)),
        "comparisonReportSha256": file_sha256(report_path),
        "boundary": str(boundary_path.relative_to(root)),
        "boundarySha256": file_sha256(boundary_path),
        "weatherContextReceipt": str(weather_receipt_path.relative_to(root)),
        "weatherContextReceiptSha256": file_sha256(weather_receipt_path),
        "automatedFindings": findings,
        "reviewGates": [
            {"id": gate, "decision": "pending", "reviewer": None, "reviewedAt": None, "evidence": None}
            for gate in REVIEW_GATES
        ],
        "reviewComplete": False,
        "promotionEligible": False,
        "outputsPromoted": False,
        "limitations": report["limitations"] + [
            "Local solar time is longitude-derived context, not a substitute for weather or field observations.",
            "Automated agreement markers organize review; they are not scientific acceptance thresholds.",
        ],
        "nextStep": "Complete technical sensor/QA, local climate interpretation, and release-scope reviews. Preserve disagreement and rejected findings.",
    }


def validate_independent_sensor_review(repo_root: Path, city_id: str) -> dict[str, Any]:
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    path = _path(root, key)
    if not path.is_file():
        return {"cityId": key, "valid": True, "status": "not_started", "reviewComplete": False, "errors": []}
    errors: list[str] = []
    try:
        dossier = json.loads(path.read_text(encoding="utf-8"))
        expected = build_independent_sensor_review(root, key)
    except (OSError, ValueError) as exc:
        return {"cityId": key, "valid": False, "status": "invalid", "reviewComplete": False, "errors": [str(exc)]}
    for field in (
        "schemaVersion", "cityId", "truthStatus", "comparisonReport",
        "comparisonReportSha256", "boundary", "boundarySha256",
        "weatherContextReceipt", "weatherContextReceiptSha256",
        "automatedFindings", "outputsPromoted", "limitations",
    ):
        if dossier.get(field) != expected.get(field):
            errors.append(f"Review dossier field {field} does not match current evidence.")
    status = dossier.get("status")
    if status not in {"review_required", "approved", "rejected"}:
        errors.append("Review status must be review_required, approved, or rejected.")
    gates = dossier.get("reviewGates") if isinstance(dossier.get("reviewGates"), list) else []
    if [gate.get("id") for gate in gates if isinstance(gate, dict)] != list(REVIEW_GATES):
        errors.append("Review dossier must contain the exact ordered review gates.")
    decisions = [gate.get("decision") for gate in gates if isinstance(gate, dict)]
    for gate in gates:
        if not isinstance(gate, dict) or gate.get("decision") not in {"pending", "approved", "rejected"}:
            errors.append("Every review gate must have a valid decision.")
            continue
        if gate.get("decision") == "pending":
            if any(gate.get(field) not in {None, ""} for field in ("reviewer", "reviewedAt", "evidence")):
                errors.append("Pending review gates cannot contain reviewer evidence.")
        else:
            if not all(isinstance(gate.get(field), str) and gate[field].strip() for field in ("reviewer", "reviewedAt", "evidence")):
                errors.append("Final review gates require reviewer, date, and evidence.")
    complete = bool(gates) and all(decision == "approved" for decision in decisions)
    rejected = "rejected" in decisions
    if dossier.get("reviewComplete") is not complete:
        errors.append("reviewComplete does not match reviewer decisions.")
    if dossier.get("promotionEligible") is not False:
        errors.append("Independent-sensor review cannot directly grant promotion eligibility.")
    expected_status = "approved" if complete else "rejected" if rejected else "review_required"
    if status != expected_status:
        errors.append("Review status does not match reviewer decisions.")
    return {"cityId": key, "valid": not errors, "status": status, "reviewComplete": complete and not errors, "errors": errors}


def record_independent_sensor_review(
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
    date.fromisoformat(reviewed_at)
    if not reviewer.strip() or not evidence.strip():
        raise ValueError("reviewer and evidence must be non-empty.")
    path = _path(root, key)
    validation = validate_independent_sensor_review(root, key)
    if validation.get("valid") is not True or validation.get("status") != "review_required":
        raise ValueError(f"Independent review is not writable: {validation.get('errors', [])}")
    payload = json.loads(path.read_text(encoding="utf-8"))
    target = next((gate for gate in payload["reviewGates"] if gate.get("id") == review_type), None)
    if not isinstance(target, dict) or target.get("decision") != "pending":
        raise ValueError("Review gate is missing or already final.")
    target.update({"decision": decision, "reviewer": reviewer, "reviewedAt": reviewed_at, "evidence": evidence})
    decisions = [gate["decision"] for gate in payload["reviewGates"]]
    payload["reviewComplete"] = all(item == "approved" for item in decisions)
    payload["status"] = "rejected" if "rejected" in decisions else "approved" if payload["reviewComplete"] else "review_required"
    original = path.read_bytes()
    _atomic_write(path, payload)
    updated = validate_independent_sensor_review(root, key)
    if updated.get("valid") is not True:
        path.write_bytes(original)
        raise RuntimeError(f"Updated independent review failed validation: {updated.get('errors', [])}")
    return updated
