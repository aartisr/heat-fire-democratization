"""Catalog-bound transaction for selecting a city's legal study geography."""

from __future__ import annotations

from datetime import date
import json
import os
from pathlib import Path
import tempfile
from urllib.parse import urlparse

from .boundary_review_package import canonical_json_bytes
from .cities import get_city_profile, normalize_city_key
from .city_jurisdiction import jurisdiction_contract


def select_city_jurisdiction(
    repo_root: Path,
    city_id: str,
    *,
    jurisdiction_id: str,
    authority: str,
    notification_or_dataset_version: str,
    effective_date: str,
    source_url: str,
    reuse_terms: str,
    source_crs: str,
    decision_notes: str,
) -> dict[str, object]:
    """Select one configured jurisdiction and preserve its decision evidence."""
    key = normalize_city_key(city_id)
    profile = get_city_profile(key)
    onboarding = profile.onboarding or {}
    options = onboarding.get("jurisdictionOptions")
    if onboarding.get("jurisdictionRequired") is not True or not isinstance(options, list):
        raise ValueError(f"City {key!r} does not declare a jurisdiction-selection contract.")
    selected = next(
        (option for option in options if isinstance(option, dict) and option.get("id") == jurisdiction_id),
        None,
    )
    if not isinstance(selected, dict) or not isinstance(selected.get("type"), str):
        raise ValueError("jurisdiction_id must match one configured city-catalog option.")
    try:
        date.fromisoformat(effective_date)
    except ValueError as exc:
        raise ValueError("effective_date must be an ISO date.") from exc
    parsed = urlparse(source_url)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError("source_url must be an HTTPS URL.")
    for label, value in {
        "authority": authority,
        "notification_or_dataset_version": notification_or_dataset_version,
        "reuse_terms": reuse_terms,
        "source_crs": source_crs,
        "decision_notes": decision_notes,
    }.items():
        if not value.strip():
            raise ValueError(f"{label} must be non-empty.")

    path = repo_root / "data" / "cities" / key / "metadata" / "jurisdiction_decision.json"
    original: bytes | None = path.read_bytes() if path.exists() else None
    if original is not None:
        try:
            existing = json.loads(original)
        except json.JSONDecodeError as exc:
            raise ValueError("Existing jurisdiction decision is invalid JSON and must be repaired manually.") from exc
        if not isinstance(existing, dict) or existing.get("status") != "selection_required" or existing.get("selectedJurisdiction") is not None:
            raise FileExistsError("Refusing to overwrite an existing jurisdiction selection.")
    payload: dict[str, object] = {
        "schemaVersion": 1,
        "cityId": key,
        "status": "selected",
        "selectedJurisdiction": {"id": selected["id"], "type": selected["type"]},
        "authority": authority,
        "notificationOrDatasetVersion": notification_or_dataset_version,
        "effectiveDate": effective_date,
        "sourceUrl": source_url,
        "licenseOrReuseTerms": reuse_terms,
        "sourceCrs": source_crs,
        "decisionNotes": decision_notes,
    }
    path.parent.mkdir(parents=True, exist_ok=True)
    descriptor, temporary_name = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(descriptor, "wb") as stream:
            stream.write(canonical_json_bytes(payload))
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temporary_name, path)
    finally:
        Path(temporary_name).unlink(missing_ok=True)
    result = jurisdiction_contract(repo_root, key)
    if not isinstance(result, dict) or result.get("status") != "ready":
        if original is None:
            path.unlink(missing_ok=True)
        else:
            path.write_bytes(original)
        raise RuntimeError(f"Jurisdiction selection failed validation: {result}")
    return payload
