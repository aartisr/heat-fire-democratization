"""One release-state contract for every catalog city and runtime."""

from __future__ import annotations

import json
from pathlib import Path

from .cities import get_city_profile, list_city_profiles, normalize_city_key, resolve_boundary_path
from .city_onboarding_contract import validate_city_onboarding
from .thermal_promotion import validate_thermal_promotion


def _safe_file(root: Path, city_root: Path, relative: object) -> Path | None:
    if not isinstance(relative, str) or not relative:
        return None
    path = (root / relative).resolve()
    return path if path.is_file() and path.is_relative_to(city_root) else None


def validate_city_release_state(repo_root: Path, city_id: str) -> dict[str, object]:
    """Classify a city without inferring capabilities from filenames."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    profile = get_city_profile(key)
    city_root = (root / "data" / "cities" / key).resolve()
    manifest_path = city_root / "metadata" / "map_layers.json"
    onboarding = validate_city_onboarding(root, key)
    errors: list[str] = []
    if not manifest_path.is_file():
        mode = "boundary_only" if resolve_boundary_path(key, repo_root=root) else "identity_only"
        if profile.bundled:
            errors.append("A bundled city must have a canonical map-layer manifest.")
        return {"cityId": key, "mode": mode, "valid": not errors, "errors": errors}
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"cityId": key, "mode": "invalid", "valid": False, "errors": [f"Manifest is unreadable: {exc}"]}
    if manifest.get("schemaVersion") != 1 or manifest.get("cityId") != key:
        errors.append("Manifest schemaVersion/cityId does not match the catalog city.")
    layers = manifest.get("layers") if isinstance(manifest.get("layers"), dict) else None
    if layers is None:
        errors.append("Manifest layers must be an object, including when intentionally empty.")
        layers = {}
    if _safe_file(root, city_root, manifest.get("boundary")) is None:
        errors.append("Manifest boundary must exist inside its own city root.")
    for role, relative in layers.items():
        if not isinstance(relative, str) or _safe_file(root, city_root, relative) is None:
            errors.append(f"Layer {role!r} must resolve to a file inside its own city root.")
    thermal_path = _safe_file(root, city_root, manifest.get("thermalMetadata")) if manifest.get("thermalMetadata") else None
    if manifest.get("thermalMetadata") and thermal_path is None:
        errors.append("Thermal metadata must resolve to a file inside its own city root.")
    if thermal_path:
        try:
            sources = json.loads(thermal_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            sources = None
        if not isinstance(sources, dict) or not sources:
            errors.append("Thermal metadata must contain at least one source record.")
        else:
            for source_id, source in sources.items():
                if not isinstance(source, dict) or not isinstance(source.get("truthStatus"), str):
                    errors.append(f"Thermal source {source_id!r} must declare truthStatus.")
                    continue
                source_file = source.get("displayFile") or source.get("file")
                if _safe_file(root, city_root, source_file) is None:
                    errors.append(f"Thermal source {source_id!r} must resolve inside its own city root.")
    spectral = bool(layers.get("cheeger") and layers.get("coolingAccess"))
    action = bool(layers.get("actionReadiness") or (layers.get("graphCoolingAccess") and layers.get("coolingAccess")))
    thermal = thermal_path is not None
    review_only = manifest.get("reviewOnly") is True
    if spectral:
        mode = "scoped_review" if review_only else "full_study"
        if not review_only and not profile.bundled:
            errors.append("A non-review spectral release must be declared bundled in the catalog.")
        if not review_only and (not action or not thermal or onboarding.get("ready") is not True):
            errors.append("A full-study release requires spectral, action, thermal, and onboarding readiness.")
    elif thermal:
        mode = "thermal_only"
        if review_only:
            errors.append("A promoted thermal-only release must not be marked reviewOnly.")
        if layers:
            errors.append("A thermal-only release cannot expose unfinished spectral/action layers.")
        if validate_thermal_promotion(root, key).get("promotionEligible") is not True:
            errors.append("A thermal-only release requires a valid checksum-bound thermal promotion record.")
        capabilities = onboarding.get("capabilities", {})
        if capabilities.get("thermal") is not True or capabilities.get("spectral") is not False or capabilities.get("actionReadiness") is not False:
            errors.append("Thermal-only runtime capabilities do not match the canonical release mode.")
    else:
        mode = "boundary_only"
        if layers:
            errors.append("A boundary-only manifest cannot contain active analysis layers.")
    return {
        "cityId": key,
        "mode": mode,
        "valid": not errors,
        "errors": errors,
        "capabilities": {"boundary": True, "thermal": thermal, "spectral": spectral, "actionReadiness": action},
    }


def validate_all_city_release_states(repo_root: Path) -> dict[str, object]:
    reports = [validate_city_release_state(repo_root, profile.key) for profile in list_city_profiles()]
    errors = [f"{report['cityId']}: {error}" for report in reports for error in report.get("errors", [])]
    return {"valid": not errors, "cityCount": len(reports), "reports": reports, "errors": errors}
