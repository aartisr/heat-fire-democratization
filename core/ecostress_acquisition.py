"""Validated execution contract for selected ECOSTRESS acquisitions.

Selection metadata is planning evidence, not a thermal observation.  This
module is the single boundary between that plan and authenticated download or
processing so every city follows the same fail-closed rules.
"""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path
from typing import Any

from .cities import normalize_city_key
from .thermal_inventory import load_provider_granules, resolve_provider_inventory


def file_sha256(path: Path) -> str:
    digest = sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_ecostress_selection(
    repo_root: Path, city_id: str, selection_path: Path,
) -> dict[str, Any]:
    """Validate a selection against the current catalog-bound inventory."""
    key = normalize_city_key(city_id)
    errors: list[str] = []
    try:
        payload = json.loads(selection_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {"cityId": key, "contractValid": False, "errors": [str(exc)], "overpasses": []}

    if not isinstance(payload, dict):
        return {"cityId": key, "contractValid": False, "errors": ["Selection must be a JSON object."], "overpasses": []}
    if payload.get("schemaVersion") != 1:
        errors.append("schemaVersion must be 1.")
    try:
        record_city = normalize_city_key(str(payload.get("cityId", "")))
    except ValueError:
        record_city = ""
    if record_city != key:
        errors.append("Selection cityId must match the requested city.")
    if payload.get("providerAdapter") != "ecostress_l2t_lste_v002":
        errors.append("providerAdapter must be ecostress_l2t_lste_v002.")
    if payload.get("outputsPromoted") is not False:
        errors.append("Selection outputsPromoted must be false.")

    inventory = resolve_provider_inventory(repo_root, key, "ecostress_l2t_lste_v002")
    if inventory is None:
        errors.append("No catalog-registered ECOSTRESS inventory is available.")
        known: dict[str, dict[str, Any]] = {}
    else:
        declared_inventory = payload.get("inventoryPath")
        try:
            declared_path = (repo_root / str(declared_inventory)).resolve()
        except (OSError, ValueError):
            declared_path = Path("/__invalid__")
        if declared_path != inventory.resolve():
            errors.append("inventoryPath does not match the catalog-registered inventory.")
        declared_digest = payload.get("inventorySha256")
        if declared_digest != file_sha256(inventory):
            errors.append("inventorySha256 does not match the registered inventory.")
        known = {
            str(item.get("producer_granule_id")): item
            for item in load_provider_granules(inventory)
        }

    groups = payload.get("selectedOverpasses")
    if not isinstance(groups, list) or not groups:
        errors.append("selectedOverpasses must be a non-empty array.")
        groups = []
    normalized_groups: list[dict[str, Any]] = []
    seen: set[str] = set()
    for index, group in enumerate(groups):
        if not isinstance(group, dict):
            errors.append(f"selectedOverpasses[{index}] must be an object.")
            continue
        captured_at = group.get("capturedAt")
        granule_ids = group.get("granuleIds")
        if not isinstance(captured_at, str) or not captured_at.strip():
            errors.append(f"selectedOverpasses[{index}].capturedAt must be non-empty.")
        if not isinstance(granule_ids, list) or not granule_ids:
            errors.append(f"selectedOverpasses[{index}].granuleIds must be non-empty.")
            continue
        valid_ids: list[str] = []
        for granule_id in granule_ids:
            if not isinstance(granule_id, str) or not granule_id:
                errors.append(f"selectedOverpasses[{index}] contains an invalid granule id.")
                continue
            if granule_id in seen:
                errors.append(f"Granule {granule_id!r} is selected more than once.")
            seen.add(granule_id)
            record = known.get(granule_id)
            if record is None:
                errors.append(f"Granule {granule_id!r} is absent from the registered inventory.")
            elif record.get("time_start") != captured_at:
                errors.append(f"Granule {granule_id!r} does not belong to overpass {captured_at!r}.")
            valid_ids.append(granule_id)
        normalized_groups.append({"capturedAt": captured_at, "granuleIds": valid_ids})

    flattened = [item for group in normalized_groups for item in group["granuleIds"]]
    if payload.get("selectedGranuleIds") != flattened:
        errors.append("selectedGranuleIds must exactly flatten selectedOverpasses in order.")
    return {
        "cityId": key,
        "contractValid": not errors,
        "errors": errors,
        "inventoryPath": str(inventory) if inventory else None,
        "selectionSha256": file_sha256(selection_path),
        "overpasses": normalized_groups,
        "granuleCount": len(flattened),
    }


def validate_download_manifest(
    manifest_path: Path, *, city_id: str, expected_captured_at: str | None = None,
) -> dict[str, Any]:
    """Verify downloaded bytes and prevent cross-city or cross-time mosaics."""
    key = normalize_city_key(city_id)
    errors: list[str] = []
    try:
        payload = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {"contractValid": False, "errors": [str(exc)], "files": []}
    if payload.get("schemaVersion") != 2:
        errors.append("Download manifest schemaVersion must be 2.")
    if payload.get("cityId") != key:
        errors.append("Download manifest cityId does not match processing city.")
    if payload.get("providerAdapter") != "ecostress_l2t_lste_v002":
        errors.append("Download manifest has an unsupported provider adapter.")
    if payload.get("tokenStored") is not False:
        errors.append("Download manifest must state that no credential was stored.")
    if payload.get("outputsPromoted") is not False:
        errors.append("Raw download outputs must remain non-promoted.")
    granules = payload.get("granules")
    if not isinstance(granules, list) or not granules:
        errors.append("Download manifest must contain granules.")
        granules = []
    captures = {item.get("timeStart") for item in granules if isinstance(item, dict)}
    if len(captures) != 1 or None in captures:
        errors.append("One processing manifest must contain exactly one observation time.")
    elif expected_captured_at is not None and captures != {expected_captured_at}:
        errors.append("Download manifest observation time does not match the selected overpass.")
    files: list[Path] = []
    for granule in granules:
        records = granule.get("files", []) if isinstance(granule, dict) else []
        kinds = {record.get("kind") for record in records if isinstance(record, dict)}
        if kinds != {"lst", "qc", "cloud", "water"}:
            errors.append("Each granule must contain exactly LST, QC, cloud, and water assets.")
        for record in records:
            path = Path(str(record.get("path", "")))
            if not path.is_file():
                errors.append(f"Downloaded asset is missing: {path}")
            elif file_sha256(path) != record.get("sha256"):
                errors.append(f"Downloaded asset checksum changed: {path}")
            files.append(path)
    return {
        "contractValid": not errors,
        "errors": errors,
        "capturedAt": next(iter(captures)) if len(captures) == 1 else None,
        "files": files,
    }
