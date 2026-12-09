"""Validate pre-registration source research without promoting it as evidence."""

from __future__ import annotations

import json
from pathlib import Path

from .cities import normalize_city_key


REQUIRED_CANDIDATE_FIELDS = (
    "id", "role", "publisher", "sourceUrl", "retrievedAt", "decisionStatus",
)


def validate_source_research(repo_root: Path, city_id: str | None) -> dict[str, object]:
    """Validate a candidate-source ledger while keeping it research-only."""
    key = normalize_city_key(city_id)
    ledger_path = repo_root / "data" / "cities" / key / "metadata" / "source_research.json"
    if not ledger_path.exists():
        return {
            "cityId": key, "status": "missing", "path": None,
            "candidateCount": 0, "errors": [],
            "warnings": ["No source-research ledger is present."],
        }
    try:
        payload = json.loads(ledger_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {
            "cityId": key, "status": "blocked",
            "path": str(ledger_path.relative_to(repo_root)),
            "candidateCount": 0,
            "errors": ["Source-research ledger must be readable JSON."],
            "warnings": [],
        }

    errors: list[str] = []
    warnings: list[str] = []
    if not isinstance(payload, dict):
        errors.append("Source-research ledger must be a JSON object.")
        candidates: list[object] = []
    else:
        if payload.get("schemaVersion") != 1:
            errors.append("Source-research schemaVersion must be 1.")
        if normalize_city_key(str(payload.get("cityId", ""))) != key:
            errors.append("Source-research cityId must match its city directory.")
        if payload.get("promotionAllowed") is not False:
            errors.append("Candidate-source research must explicitly set promotionAllowed to false.")
        candidates = payload.get("candidates", [])
        if not isinstance(candidates, list):
            errors.append("Source-research candidates must be an array.")
            candidates = []

    ids: set[str] = set()
    for index, candidate in enumerate(candidates):
        label = f"candidate[{index}]"
        if not isinstance(candidate, dict):
            errors.append(f"{label} must be an object.")
            continue
        missing = [
            field for field in REQUIRED_CANDIDATE_FIELDS
            if not isinstance(candidate.get(field), str) or not str(candidate[field]).strip()
        ]
        if missing:
            errors.append(f"{label} is missing required fields: {', '.join(missing)}.")
            continue
        candidate_id = str(candidate["id"])
        if candidate_id in ids:
            errors.append(f"Candidate id {candidate_id!r} is duplicated.")
        ids.add(candidate_id)
        if not str(candidate["sourceUrl"]).startswith("https://"):
            errors.append(f"{candidate_id}: sourceUrl must use HTTPS.")
        if candidate.get("registrationEligible") is True:
            if candidate.get("machineReadable") is not True:
                errors.append(f"{candidate_id}: registration-eligible data must be machine-readable.")
            if not isinstance(candidate.get("licenseOrReuseTerms"), str) or not str(candidate["licenseOrReuseTerms"]).strip():
                errors.append(f"{candidate_id}: registration-eligible data must document license or reuse terms.")
            if not isinstance(candidate.get("jurisdictionScope"), str) or not str(candidate["jurisdictionScope"]).strip():
                errors.append(f"{candidate_id}: registration-eligible data must declare jurisdiction scope.")
        elif candidate.get("role") in {"boundary_candidate", "thermal_candidate"}:
            warnings.append(f"{candidate_id} remains research-only and cannot be registered yet.")

    return {
        "cityId": key,
        "status": "blocked" if errors else "research_in_progress",
        "path": str(ledger_path.relative_to(repo_root)),
        "candidateCount": len(candidates),
        "errors": errors,
        "warnings": warnings,
    }
