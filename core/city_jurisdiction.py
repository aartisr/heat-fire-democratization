"""Generic jurisdiction-selection contract for city onboarding.

Cities opt into this gate through ``city_catalog.json``. The implementation is
configuration-driven: no city name is special-cased, and an absent decision
fails closed without preventing the safe ``upload_first`` experience.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Mapping

from .cities import get_city_profile, normalize_city_key


def _configured_options(city_id: str) -> tuple[dict[str, object], ...]:
    onboarding = get_city_profile(city_id).onboarding or {}
    raw_options = onboarding.get("jurisdictionOptions", [])
    if not isinstance(raw_options, list):
        return ()
    return tuple(dict(option) for option in raw_options if isinstance(option, dict))


def jurisdiction_contract(
    repo_root: Path,
    city_id: str | None,
    runtime_city: Mapping[str, object] | None = None,
) -> dict[str, object] | None:
    """Return a jurisdiction check, or ``None`` when the city does not require one."""
    key = normalize_city_key(city_id)
    profile = get_city_profile(key)
    onboarding = profile.onboarding or {}
    if onboarding.get("jurisdictionRequired") is not True:
        return None

    options = _configured_options(key)
    option_by_id = {
        str(option.get("id")): option
        for option in options
        if isinstance(option.get("id"), str) and option.get("id")
    }
    configuration_errors: list[str] = []
    if not options:
        configuration_errors.append("Jurisdiction selection is required, but the city catalog declares no options.")
    elif len(option_by_id) != len(options):
        configuration_errors.append("Jurisdiction option identifiers must be unique, non-empty strings.")
    for option in options:
        if not all(isinstance(option.get(field), str) and str(option[field]).strip() for field in ("id", "type", "label", "description")):
            configuration_errors.append("Every jurisdiction option must define id, type, label, and description.")
            break
    if configuration_errors:
        return {
            "status": "blocked",
            "detail": " ".join(configuration_errors),
            "selected": None,
            "errors": configuration_errors,
            "nextSteps": ["Repair the city catalog jurisdiction configuration."],
        }

    runtime = runtime_city or {}
    runtime_id = runtime.get("jurisdictionId")
    runtime_type = runtime.get("jurisdictionType")
    if isinstance(runtime_id, str) and runtime_id:
        decision: dict[str, object] = {
            "selectedJurisdiction": {"id": runtime_id, "type": runtime_type},
        }
    else:
        decision_path = repo_root / "data" / "cities" / key / "metadata" / "jurisdiction_decision.json"
        try:
            payload = json.loads(decision_path.read_text(encoding="utf-8"))
            decision = payload if isinstance(payload, dict) else {}
        except FileNotFoundError:
            decision = {}
        except (OSError, json.JSONDecodeError):
            return {
                "status": "blocked",
                "detail": "The jurisdiction decision record is unreadable or invalid JSON.",
                "selected": None,
                "errors": ["The jurisdiction decision record must be valid JSON."],
                "nextSteps": ["Repair the jurisdiction decision record before registering a boundary."],
            }

    decision_city_id = decision.get("cityId")
    if decision_city_id is not None and normalize_city_key(str(decision_city_id)) != key:
        return {
            "status": "blocked",
            "detail": "The jurisdiction decision record belongs to a different city.",
            "selected": None,
            "errors": ["The jurisdiction decision cityId must match the city being onboarded."],
            "nextSteps": ["Move or correct the jurisdiction decision record before registering a boundary."],
        }

    selected = decision.get("selectedJurisdiction")
    if selected is None:
        return {
            "status": "missing",
            "detail": str(onboarding.get("scopeNotice") or "Choose the legal study geography before registering a boundary."),
            "selected": None,
            "errors": [],
            "nextSteps": ["Select and record the legal study jurisdiction before registering its boundary."],
        }
    if not isinstance(selected, dict):
        return {
            "status": "blocked",
            "detail": "Selected jurisdiction must be an object containing a configured id and type.",
            "selected": None,
            "errors": ["The selected jurisdiction record has an invalid shape."],
            "nextSteps": ["Choose one of the jurisdiction options declared in the city catalog."],
        }
    selected_id = selected.get("id")
    selected_type = selected.get("type")
    option = option_by_id.get(str(selected_id))
    if option is None or selected_type != option.get("type"):
        return {
            "status": "blocked",
            "detail": "The selected jurisdiction does not match a configured city-catalog option.",
            "selected": selected,
            "errors": ["Jurisdiction id and type must match one configured option."],
            "nextSteps": ["Select a valid jurisdiction and preserve its authoritative source in provenance."],
        }
    return {
        "status": "ready",
        "detail": f"Study scope is explicitly set to {option['label']}.",
        "selected": {"id": selected_id, "type": selected_type, "label": option["label"]},
        "errors": [],
        "nextSteps": [],
    }
