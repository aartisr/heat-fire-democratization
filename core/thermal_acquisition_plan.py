"""City-neutral contract for planning observed thermal evidence acquisition.

The plan is intentionally separate from ``thermal_sources.json``. A plan may
describe adapters and discovery policy, but it cannot make an observation or
promotion claim before a boundary and a hashed scene inventory exist.
"""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlparse

from .boundary_promotion import validate_boundary_promotion
from .cities import normalize_city_key


ALLOWED_STATUSES = frozenset({
    "blocked_by_boundary", "research", "inventory_ready", "processing_approved",
})
ADAPTER_CONTRACTS: dict[str, dict[str, object]] = {
    "landsat_c2_l2_st": {
        "requiredAssets": frozenset({"ST_B10", "QA_PIXEL", "QA_RADSAT"}),
        "sourceUnits": "kelvin",
        "targetUnits": "degrees Celsius",
    },
    "ecostress_l2t_lste_v002": {
        "requiredAssets": frozenset({"LST", "QC", "cloud", "water"}),
        "sourceUnits": "kelvin",
        "targetUnits": "degrees Celsius",
    },
}
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")


def _https_url(value: object) -> bool:
    if not isinstance(value, str):
        return False
    parsed = urlparse(value)
    return parsed.scheme == "https" and bool(parsed.netloc)


def _iso_date(value: object) -> bool:
    if not isinstance(value, str):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _file_sha256(path: Path) -> str:
    digest = sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_thermal_acquisition_plan(repo_root: Path, city_id: str | None) -> dict[str, object]:
    """Validate a planning record while preventing planned data from becoming evidence."""
    key = normalize_city_key(city_id)
    path = repo_root / "data" / "cities" / key / "metadata" / "thermal_acquisition_plan.json"
    if not path.is_file():
        return {
            "cityId": key,
            "contractValid": True,
            "status": "not_started",
            "acquisitionEligible": False,
            "candidateCount": 0,
            "errors": [],
        }
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {
            "cityId": key,
            "contractValid": False,
            "status": "blocked",
            "acquisitionEligible": False,
            "candidateCount": 0,
            "errors": [f"Thermal acquisition plan is not valid JSON: {exc}"],
        }
    errors: list[str] = []
    if not isinstance(payload, dict):
        payload = {}
        errors.append("Thermal acquisition plan must be a JSON object.")
    if payload.get("schemaVersion") != 1:
        errors.append("schemaVersion must be 1.")
    try:
        record_city = normalize_city_key(str(payload.get("cityId")))
    except ValueError:
        record_city = ""
    if record_city != key:
        errors.append("cityId must match the city being validated.")
    status = payload.get("status")
    if status not in ALLOWED_STATUSES:
        errors.append(f"status must be one of {sorted(ALLOWED_STATUSES)}.")
    if payload.get("outputsPromoted") is not False:
        errors.append("A thermal acquisition plan must set outputsPromoted to false.")
    if payload.get("truthStatus") != "planned_not_observed":
        errors.append("A thermal acquisition plan must use truthStatus 'planned_not_observed'.")

    boundary = validate_boundary_promotion(repo_root, key)
    boundary_ready = boundary.get("promotionEligible") is True
    if status == "blocked_by_boundary":
        reasons = payload.get("blockingReasons")
        if not isinstance(reasons, list) or not reasons or not all(isinstance(item, str) and item.strip() for item in reasons):
            errors.append("blocked_by_boundary requires at least one non-empty blocking reason.")
        if boundary_ready:
            errors.append("Plan cannot remain blocked_by_boundary after boundary promotion becomes eligible.")
    elif status in {"research", "inventory_ready", "processing_approved"} and not boundary_ready:
        errors.append("A promotion-eligible boundary is required before thermal research, inventory, or processing approval.")

    candidates = payload.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        errors.append("candidates must be a non-empty array.")
        candidates = []
    candidate_ids: set[str] = set()
    primary_count = 0
    for index, candidate in enumerate(candidates):
        label = f"candidates[{index}]"
        if not isinstance(candidate, dict):
            errors.append(f"{label} must be an object.")
            continue
        for field in ("id", "role", "adapter", "provider", "product", "sourceUrl", "qualityMaskRule"):
            if not isinstance(candidate.get(field), str) or not str(candidate[field]).strip():
                errors.append(f"{label}.{field} must be a non-empty string.")
        candidate_id = candidate.get("id")
        if isinstance(candidate_id, str):
            if candidate_id in candidate_ids:
                errors.append(f"Candidate id {candidate_id!r} is duplicated.")
            candidate_ids.add(candidate_id)
        if candidate.get("role") not in {"primary", "secondary"}:
            errors.append(f"{label}.role must be primary or secondary.")
        elif candidate.get("role") == "primary":
            primary_count += 1
        if not _https_url(candidate.get("sourceUrl")):
            errors.append(f"{label}.sourceUrl must be an HTTPS URL.")
        adapter = candidate.get("adapter")
        contract = ADAPTER_CONTRACTS.get(str(adapter))
        if contract is None:
            errors.append(f"{label}.adapter is not a registered thermal product adapter.")
        else:
            assets = candidate.get("requiredAssets")
            if not isinstance(assets, list) or not contract["requiredAssets"].issubset(set(assets)):
                errors.append(f"{label}.requiredAssets does not satisfy the {adapter} adapter contract.")
            if candidate.get("sourceUnits") != contract["sourceUnits"]:
                errors.append(f"{label}.sourceUnits must be {contract['sourceUnits']!r}.")
            if candidate.get("targetUnits") != contract["targetUnits"]:
                errors.append(f"{label}.targetUnits must be {contract['targetUnits']!r}.")
        if candidate.get("outputsPromoted") is not False:
            errors.append(f"{label}.outputsPromoted must be false.")
    if primary_count != 1:
        errors.append("Exactly one thermal acquisition candidate must have role 'primary'.")

    discovery = payload.get("discoveryPolicy")
    if not isinstance(discovery, dict):
        errors.append("discoveryPolicy must be an object.")
        discovery = {}
    if discovery.get("rankBy") != "qa_valid_boundary_coverage_then_recency":
        errors.append("discoveryPolicy.rankBy must prioritize QA-valid boundary coverage before recency.")
    if discovery.get("reportedCloudCoverIsSelectionProof") is not False:
        errors.append("Reported scene cloud cover must not be treated as selection proof.")
    if discovery.get("autoPromoteScenes") is not False:
        errors.append("Scene discovery must not auto-promote scenes.")
    date_window = discovery.get("dateWindow")
    if status in {"research", "inventory_ready", "processing_approved"}:
        if not isinstance(date_window, dict) or not _iso_date(date_window.get("start")) or not _iso_date(date_window.get("end")):
            errors.append("Active thermal plans require ISO start and end dates.")
        elif str(date_window["start"]) > str(date_window["end"]):
            errors.append("Discovery start date must not follow end date.")
        window_review = discovery.get("dateWindowReview")
        if not isinstance(window_review, dict) or window_review.get("decision") != "approved":
            errors.append("Active thermal plans require an approved dateWindowReview.")
        else:
            for field in ("reviewer", "reviewedAt", "evidence"):
                if not isinstance(window_review.get(field), str) or not str(window_review[field]).strip():
                    errors.append(f"discoveryPolicy.dateWindowReview.{field} must be non-empty.")
            if window_review.get("reviewedAt") is not None and not _iso_date(window_review.get("reviewedAt")):
                errors.append("discoveryPolicy.dateWindowReview.reviewedAt must be an ISO date.")

    inventory = payload.get("sceneInventory")
    if inventory is not None and status not in {"inventory_ready", "processing_approved"}:
        errors.append("sceneInventory must remain null until the plan reaches inventory_ready.")
    if status in {"inventory_ready", "processing_approved"}:
        if not isinstance(inventory, dict):
            errors.append("Inventory-ready plans must declare a hashed sceneInventory.")
        else:
            relative = inventory.get("path")
            digest = inventory.get("sha256")
            inventory_path = (repo_root / relative).resolve() if isinstance(relative, str) else None
            city_root = (repo_root / "data" / "cities" / key).resolve()
            if inventory_path is None or not inventory_path.is_file() or city_root not in inventory_path.parents:
                errors.append("sceneInventory.path must be an existing file inside the city directory.")
            if not isinstance(digest, str) or not SHA256_PATTERN.fullmatch(digest):
                errors.append("sceneInventory.sha256 must be a SHA-256 digest.")
            elif inventory_path is not None and inventory_path.is_file() and _file_sha256(inventory_path) != digest:
                errors.append("sceneInventory.sha256 does not match the inventory file.")
            if inventory_path is not None and inventory_path.is_file():
                try:
                    inventory_payload = json.loads(inventory_path.read_text(encoding="utf-8"))
                except (OSError, json.JSONDecodeError):
                    errors.append("sceneInventory.path must contain valid JSON.")
                else:
                    if not isinstance(inventory_payload, dict) or inventory_payload.get("cityId") != key:
                        errors.append("Scene inventory must be an object with the matching cityId.")
                    if not isinstance(inventory_payload, dict) or inventory_payload.get("outputsPromoted") is not False:
                        errors.append("Scene inventory must explicitly remain non-promoted.")
                    if isinstance(inventory_payload, dict) and inventory_payload.get("truthStatus") == "provider_metadata_not_observations":
                        if inventory_payload.get("schemaVersion") != 1:
                            errors.append("Provider scene inventory schemaVersion must be 1.")
                        providers = inventory_payload.get("providers")
                        if not isinstance(providers, list) or not providers:
                            errors.append("Provider scene inventory must declare captured provider responses.")
                        else:
                            for index, provider in enumerate(providers):
                                if not isinstance(provider, dict):
                                    errors.append(f"Scene inventory providers[{index}] must be an object.")
                                    continue
                                response_value = provider.get("response")
                                response_path = (
                                    (repo_root / response_value).resolve()
                                    if isinstance(response_value, str) else None
                                )
                                response_digest = provider.get("responseSha256")
                                if (
                                    response_path is None
                                    or not response_path.is_file()
                                    or city_root not in response_path.parents
                                ):
                                    errors.append(
                                        f"Scene inventory providers[{index}].response must be an existing city file."
                                    )
                                elif not isinstance(response_digest, str) or not SHA256_PATTERN.fullmatch(response_digest):
                                    errors.append(
                                        f"Scene inventory providers[{index}].responseSha256 must be a SHA-256 digest."
                                    )
                                elif _file_sha256(response_path) != response_digest:
                                    errors.append(
                                        f"Scene inventory providers[{index}].responseSha256 does not match its file."
                                    )

    if status == "processing_approved":
        scene_qa = payload.get("sceneQa")
        qa_payload: dict[str, object] | None = None
        qa_digest: str | None = None
        if not isinstance(scene_qa, dict):
            errors.append("processing_approved requires a checksum-bound sceneQa report.")
        else:
            qa_relative = scene_qa.get("path")
            qa_digest = scene_qa.get("sha256") if isinstance(scene_qa.get("sha256"), str) else None
            qa_path = (repo_root / qa_relative).resolve() if isinstance(qa_relative, str) else None
            city_root = (repo_root / "data" / "cities" / key).resolve()
            if qa_path is None or not qa_path.is_file() or city_root not in qa_path.parents:
                errors.append("sceneQa.path must be an existing file inside the city directory.")
            elif not qa_digest or not SHA256_PATTERN.fullmatch(qa_digest) or _file_sha256(qa_path) != qa_digest:
                errors.append("sceneQa.sha256 must match the scene QA report.")
            else:
                try:
                    loaded_qa = json.loads(qa_path.read_text(encoding="utf-8"))
                    qa_payload = loaded_qa if isinstance(loaded_qa, dict) else None
                except (OSError, json.JSONDecodeError):
                    qa_payload = None
                if not qa_payload:
                    errors.append("sceneQa.path must contain a JSON object.")
                elif not (
                    qa_payload.get("schemaVersion") == 1
                    and qa_payload.get("cityId") == key
                    and qa_payload.get("status") == "diagnostic"
                    and qa_payload.get("truthStatus") == "qa_diagnostic_not_observation"
                    and qa_payload.get("outputsPromoted") is False
                    and qa_payload.get("rankingPolicy") == "qa_valid_boundary_coverage_then_recency"
                ):
                    errors.append("sceneQa report violates the non-promoted ranking contract.")
        review = payload.get("processingReview")
        if not isinstance(review, dict) or review.get("decision") != "approved":
            errors.append("processing_approved requires an approved processingReview.")
        else:
            for field in ("reviewer", "reviewedAt", "evidence"):
                if not isinstance(review.get(field), str) or not str(review[field]).strip():
                    errors.append(f"processingReview.{field} must be a non-empty string.")
            if review.get("reviewedAt") is not None and not _iso_date(review.get("reviewedAt")):
                errors.append("processingReview.reviewedAt must be an ISO date.")
            selected_id = review.get("selectedSceneId")
            ranked_scenes = qa_payload.get("scenes", []) if qa_payload else []
            selected = next((item for item in ranked_scenes if isinstance(item, dict) and item.get("sceneId") == selected_id), None)
            if not isinstance(selected_id, str) or not selected_id or selected is None:
                errors.append("processingReview.selectedSceneId must identify a scene in sceneQa.")
            elif selected.get("qaRank") != 1 or float(selected.get("validFractionWithinBoundary", 0.0)) <= 0:
                errors.append("processingReview.selectedSceneId must be the top QA-valid boundary-coverage scene.")
            if review.get("sceneQaSha256") != qa_digest:
                errors.append("processingReview.sceneQaSha256 must bind the approval to sceneQa.")

    acquisition_eligible = status == "research" and boundary_ready and not errors
    return {
        "cityId": key,
        "contractValid": not errors,
        "status": status,
        "acquisitionEligible": acquisition_eligible,
        "candidateCount": len(candidates),
        "boundaryPromotionEligible": boundary_ready,
        "errors": errors,
    }

