"""Fail-closed transaction for registering an approved boundary package."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import os
from pathlib import Path
import tempfile

from .boundary_promotion import validate_boundary_promotion
from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key, validate_boundary_bounds


def _remove_candidate_markers(payload: object) -> object:
    if isinstance(payload, list):
        return [_remove_candidate_markers(value) for value in payload]
    if not isinstance(payload, dict):
        return payload
    cleaned = {
        key: _remove_candidate_markers(value)
        for key, value in payload.items()
        if key != "candidateOnly"
    }
    return cleaned


def register_approved_boundary(
    repo_root: Path,
    city_id: str,
    *,
    registered_at: str,
    registered_by: str,
) -> dict[str, object]:
    """Register approved derived geometry, writing the canonical file last.

    Existing registration artifacts are never overwritten.  The canonical
    boundary is the commit marker, so interrupted metadata writes cannot make
    a partial package visible to the runtime resolver.
    """
    key = normalize_city_key(city_id)
    try:
        date.fromisoformat(registered_at)
    except ValueError as exc:
        raise ValueError("registered_at must be an ISO date.") from exc
    if not registered_by.strip():
        raise ValueError("registered_by must be non-empty.")

    gate = validate_boundary_promotion(repo_root, key)
    if gate.get("promotionEligible") is not True:
        detail = "; ".join(str(item) for item in gate.get("errors", [])) or str(gate.get("status"))
        raise ValueError(f"Boundary promotion is not eligible: {detail}")

    city_root = repo_root / "data" / "cities" / key
    promotion_path = city_root / "metadata" / "boundary_promotion.json"
    promotion = json.loads(promotion_path.read_text(encoding="utf-8"))
    derived_relative = promotion["transformation"]["derivedArtifact"]
    derived_path = repo_root / derived_relative
    derived = json.loads(derived_path.read_text(encoding="utf-8"))
    canonical_payload = _remove_candidate_markers(derived)
    if not isinstance(canonical_payload, dict):
        raise ValueError("Derived boundary must be a GeoJSON object.")
    bounds = validate_boundary_bounds(key, canonical_payload)
    canonical_bytes = canonical_json_bytes(canonical_payload)
    canonical_digest = sha256(canonical_bytes).hexdigest()
    promotion_digest = sha256(promotion_path.read_bytes()).hexdigest()

    relative = {
        "canonical": f"data/cities/{key}/boundary/municipal_boundary.geojson",
        "provenance": f"data/cities/{key}/metadata/boundary_provenance.json",
        "validation": f"data/cities/{key}/metadata/boundary_validation.json",
        "registration": f"data/cities/{key}/metadata/boundary_registration.json",
    }
    targets = {name: repo_root / path for name, path in relative.items()}
    existing = [path.relative_to(repo_root).as_posix() for path in targets.values() if path.exists()]
    if existing:
        raise FileExistsError(f"Refusing to overwrite boundary registration artifacts: {existing}")

    source = promotion["source"]
    jurisdiction = promotion["jurisdiction"]
    candidate_report = json.loads(
        (repo_root / promotion["validation"]["candidateReport"]).read_text(encoding="utf-8")
    )
    provenance = {
        "schemaVersion": 1,
        "cityId": key,
        "sourceUrl": source["sourceUrl"],
        "publisher": source["publisher"],
        "licenseOrReuseTerms": source["licenseOrReuseTerms"],
        "retrievedAt": source["retrievedAt"],
        "sourceArtifact": source["artifact"],
        "sourceSha256": source["sha256"],
        "derivedArtifact": derived_relative,
        "promotedArtifact": relative["canonical"],
        "sha256": canonical_digest,
        "jurisdiction": jurisdiction,
        "transformation": promotion["transformation"],
        "truthStatus": "reviewed_boundary",
    }
    validation = {
        "schemaVersion": 1,
        "cityId": key,
        "valid": True,
        "validatedAt": registered_at,
        "sourceArtifact": relative["canonical"],
        "features": candidate_report.get("features"),
        "geometryTypes": candidate_report.get("geometryTypes"),
        "observedBoundsWgs84": list(bounds),
        "catalogBoundsWgs84": candidate_report.get("catalogBoundsWgs84"),
        "areaKm2": candidate_report.get("areaKm2"),
        "crs": "EPSG:4326",
        "reviews": promotion["reviews"],
    }
    registration = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "registered",
        "registeredAt": registered_at,
        "registeredBy": registered_by,
        "canonicalArtifact": relative["canonical"],
        "canonicalSha256": canonical_digest,
        "promotionRecord": promotion_path.relative_to(repo_root).as_posix(),
        "promotionSha256": promotion_digest,
    }

    city_root.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="boundary-registration-", dir=city_root) as staging_name:
        staging = Path(staging_name)
        staged = {
            "provenance": staging / "boundary_provenance.json",
            "validation": staging / "boundary_validation.json",
            "registration": staging / "boundary_registration.json",
            "canonical": staging / "municipal_boundary.geojson",
        }
        staged["provenance"].write_bytes(canonical_json_bytes(provenance))
        staged["validation"].write_bytes(canonical_json_bytes(validation))
        staged["registration"].write_bytes(canonical_json_bytes(registration))
        staged["canonical"].write_bytes(canonical_bytes)
        for name in ("provenance", "validation", "registration", "canonical"):
            targets[name].parent.mkdir(parents=True, exist_ok=True)
            os.replace(staged[name], targets[name])
    return registration
