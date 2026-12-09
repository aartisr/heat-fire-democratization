"""Atomic, hash-bound promotion contract for reviewed thermal evidence."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import os
from pathlib import Path
import tempfile

from .cities import normalize_city_key
from .thermal_candidate import validate_thermal_candidate
from .thermal_candidate_review import validate_thermal_candidate_review


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _json_digest(payload: dict[str, object]) -> str:
    return sha256((json.dumps(payload, indent=2) + "\n").encode()).hexdigest()


def _atomic_write(path: Path, payload: dict[str, object]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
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


def _paths(root: Path, key: str) -> dict[str, Path]:
    metadata = root / "data" / "cities" / key / "metadata"
    return {
        "review": metadata / "thermal_candidate_review.json",
        "sources": metadata / "thermal_sources.json",
        "manifest": metadata / "map_layers.json",
        "promotion": metadata / "thermal_promotion.json",
    }


def _release_payloads(root: Path, key: str, candidate: dict[str, object]) -> tuple[dict[str, object], dict[str, object]]:
    boundary = f"data/cities/{key}/boundary/municipal_boundary.geojson"
    source_id = f"landsat-{str(candidate['sceneId']).lower().replace('_', '-')}"
    coverage = float(candidate["coverageFractionWithinBoundary"])
    limitations = [str(item) for item in candidate.get("limitations", [])]
    source = {
        source_id: {
            "enabled": True,
            "source": candidate["source"],
            "provider": candidate["provider"],
            "sensor": "Landsat OLI/TIRS",
            "scene_ids": [candidate["sceneId"]],
            "captured_at": candidate["capturedAt"],
            "resolution_m": candidate["sourceResolutionM"],
            "units": candidate["units"],
            "bounds_wgs84": candidate["bounds_wgs84"],
            "coverageFraction": coverage,
            "file": candidate["arrayPath"],
            "displayFile": candidate["arrayPath"],
            "validMaskFile": candidate["validMaskPath"],
            "metadataFile": str(candidate["__metadata_path"]),
            "truthStatus": "observed",
            "outputsPromoted": True,
            "citywide": False,
            "promotionException": (
                f"{coverage:.3%} of the registered boundary has valid observations from one daytime scene; "
                "missing pixels remain unavailable and interpretation is limited to scoped investigation."
            ),
            "limitations": limitations,
        }
    }
    manifest = {
        "schemaVersion": 1,
        "cityId": key,
        "reviewOnly": False,
        "releaseStatus": "promoted thermal evidence; spectral, priority, and action layers are not released",
        "boundary": boundary,
        "layers": {},
        "thermalMetadata": f"data/cities/{key}/metadata/thermal_sources.json",
        "contract": {
            "studyArea": "registered municipal boundary",
            "analysisScope": "single-scene observed land-surface-temperature investigation",
            "promotionException": {
                "type": "single_scene_thermal_only",
                "coverageFraction": coverage,
                "missingCoverageRemainsUnavailable": True,
                "spectralLayersReleased": False,
                "actionReadinessReleased": False,
                "localInterpretationReviewRequired": True,
            },
        },
    }
    return source, manifest


def promote_thermal_candidate(repo_root: Path, city_id: str, *, promoted_by: str, promoted_at: str) -> dict[str, object]:
    """Promote exactly one approved candidate in an atomic, reversible transaction."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    if not promoted_by.strip():
        raise ValueError("promoted_by must be non-empty.")
    try:
        date.fromisoformat(promoted_at)
    except ValueError as exc:
        raise ValueError("promoted_at must be an ISO date.") from exc
    paths = _paths(root, key)
    review_gate = validate_thermal_candidate_review(root, key, paths["review"])
    if review_gate.get("promotionEligible") is not True:
        raise ValueError(f"Thermal review is not promotion-eligible: {review_gate.get('errors', [])}")
    review = json.loads(paths["review"].read_text(encoding="utf-8"))
    candidate_path = (root / str(review["candidate"])).resolve()
    candidate_gate = validate_thermal_candidate(root, key, candidate_path)
    if candidate_gate.get("valid") is not True:
        raise ValueError(f"Thermal candidate is invalid: {candidate_gate.get('errors', [])}")
    candidate = json.loads(candidate_path.read_text(encoding="utf-8"))
    candidate["__metadata_path"] = str(candidate_path.relative_to(root))
    sources, manifest = _release_payloads(root, key, candidate)
    record = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "promoted",
        "truthStatus": "reviewed_observed_thermal_evidence",
        "promotedBy": promoted_by,
        "promotedAt": promoted_at,
        "reviewDossier": str(paths["review"].relative_to(root)),
        "reviewDossierSha256": _digest(paths["review"]),
        "candidateMetadata": str(candidate_path.relative_to(root)),
        "candidateMetadataSha256": _digest(candidate_path),
        "artifacts": {
            "temperature": {"path": candidate["arrayPath"], "sha256": candidate["arraySha256"]},
            "validMask": {"path": candidate["validMaskPath"], "sha256": candidate["validMaskSha256"]},
        },
        "thermalSources": str(paths["sources"].relative_to(root)),
        "thermalSourcesSha256": _json_digest(sources),
        "mapManifest": str(paths["manifest"].relative_to(root)),
        "mapManifestSha256": _json_digest(manifest),
        "limitations": candidate["limitations"],
    }
    originals = {name: path.read_bytes() if path.exists() else None for name, path in paths.items() if name != "review"}
    try:
        _atomic_write(paths["sources"], sources)
        _atomic_write(paths["manifest"], manifest)
        _atomic_write(paths["promotion"], record)
        result = validate_thermal_promotion(root, key)
        if result.get("promotionEligible") is not True:
            raise RuntimeError(f"Thermal promotion transaction failed validation: {result.get('errors', [])}")
    except Exception:
        for name, content in originals.items():
            path = paths[name]
            if content is None:
                path.unlink(missing_ok=True)
            else:
                path.write_bytes(content)
        raise
    return result


def validate_thermal_promotion(repo_root: Path, city_id: str) -> dict[str, object]:
    """Validate the complete release chain; any drift revokes runtime eligibility."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    paths = _paths(root, key)
    errors: list[str] = []
    try:
        record = json.loads(paths["promotion"].read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": key, "valid": False, "promotionEligible": False, "errors": [f"Thermal promotion record is unreadable: {exc}"]}
    if record.get("schemaVersion") != 1 or record.get("cityId") != key or record.get("status") != "promoted":
        errors.append("Thermal promotion identity or status is invalid.")
    review_gate = validate_thermal_candidate_review(root, key, paths["review"])
    if review_gate.get("promotionEligible") is not True or _digest(paths["review"]) != record.get("reviewDossierSha256"):
        errors.append("Approved thermal review is missing, ineligible, or has drifted.")
    candidate_rel = record.get("candidateMetadata")
    candidate_path = (root / candidate_rel).resolve() if isinstance(candidate_rel, str) else None
    if candidate_path is None or not candidate_path.is_file() or _digest(candidate_path) != record.get("candidateMetadataSha256"):
        errors.append("Promoted candidate metadata is missing or has drifted.")
    else:
        candidate_gate = validate_thermal_candidate(root, key, candidate_path)
        if candidate_gate.get("valid") is not True:
            errors.append("Promoted candidate no longer passes the source candidate contract.")
    for name, hash_field in (("sources", "thermalSourcesSha256"), ("manifest", "mapManifestSha256")):
        path = paths[name]
        if not path.is_file() or _digest(path) != record.get(hash_field):
            errors.append(f"Canonical thermal {name} artifact is missing or has drifted.")
    artifacts = record.get("artifacts") if isinstance(record.get("artifacts"), dict) else {}
    city_root = (root / "data" / "cities" / key).resolve()
    for artifact_name in ("temperature", "validMask"):
        spec = artifacts.get(artifact_name) if isinstance(artifacts, dict) else None
        artifact_path = (root / spec.get("path")).resolve() if isinstance(spec, dict) and isinstance(spec.get("path"), str) else None
        if artifact_path is None or not artifact_path.is_file() or city_root not in artifact_path.parents or _digest(artifact_path) != spec.get("sha256"):
            errors.append(f"Promoted {artifact_name} artifact is missing, out of scope, or has drifted.")
    return {"cityId": key, "valid": not errors, "promotionEligible": not errors, "errors": errors}
