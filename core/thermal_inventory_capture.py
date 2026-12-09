"""Bounded capture and registration of thermal-provider inventory metadata."""

from __future__ import annotations

from datetime import date
from hashlib import sha256
import json
import os
from pathlib import Path
import tempfile
from typing import Callable
import urllib.parse
import urllib.request

from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key
from .thermal_acquisition_plan import validate_thermal_acquisition_plan
from .thermal_inventory_requests import build_thermal_inventory_requests


MAX_PROVIDER_RESPONSE_BYTES = 20 * 1024 * 1024


def _sha256(raw: bytes) -> str:
    return sha256(raw).hexdigest()


def _result_count(adapter: str, payload: dict[str, object]) -> int:
    if adapter == "landsat_c2_l2_st":
        values = payload.get("features")
    elif adapter == "ecostress_l2t_lste_v002":
        feed = payload.get("feed")
        values = feed.get("entry") if isinstance(feed, dict) else None
    else:
        raise ValueError(f"Unsupported thermal inventory adapter {adapter!r}.")
    if not isinstance(values, list):
        raise ValueError(f"Provider response for {adapter!r} has an unexpected shape.")
    return len(values)


def fetch_provider_responses(
    requests_payload: dict[str, object],
    *,
    timeout_seconds: float = 45,
    opener: Callable[..., object] = urllib.request.urlopen,
) -> dict[str, bytes]:
    """Execute only deterministic allowlisted requests with bounded responses."""
    if timeout_seconds <= 0 or timeout_seconds > 120:
        raise ValueError("timeout_seconds must be greater than 0 and no more than 120.")
    responses: dict[str, bytes] = {}
    for item in requests_payload.get("requests", []):
        if not isinstance(item, dict):
            raise ValueError("Thermal inventory request entry must be an object.")
        candidate_id = str(item["candidateId"])
        adapter = str(item["adapter"])
        request_spec = item["request"]
        if not isinstance(request_spec, dict):
            raise ValueError("Thermal inventory request specification must be an object.")
        url = str(request_spec["url"])
        if adapter == "landsat_c2_l2_st":
            if url != "https://landsatlook.usgs.gov/stac-server/search":
                raise ValueError("Landsat inventory URL is not allowlisted.")
            raw_body = json.dumps(request_spec["body"], separators=(",", ":")).encode()
            request = urllib.request.Request(
                url, data=raw_body, method="POST",
                headers={"Content-Type": "application/json", "User-Agent": "urban-heat-democratization/1.0"},
            )
        elif adapter == "ecostress_l2t_lste_v002":
            if url != "https://cmr.earthdata.nasa.gov/search/granules.json":
                raise ValueError("ECOSTRESS inventory URL is not allowlisted.")
            query = urllib.parse.urlencode(request_spec["query"])
            request = urllib.request.Request(
                f"{url}?{query}", headers={"User-Agent": "urban-heat-democratization/1.0"},
            )
        else:
            raise ValueError(f"Unsupported thermal inventory adapter {adapter!r}.")
        with opener(request, timeout=timeout_seconds) as response:
            raw = response.read(MAX_PROVIDER_RESPONSE_BYTES + 1)
        if not raw or len(raw) > MAX_PROVIDER_RESPONSE_BYTES:
            raise ValueError(f"Provider response for {candidate_id!r} is empty or too large.")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Provider response for {candidate_id!r} is not JSON.") from exc
        if not isinstance(payload, dict):
            raise ValueError(f"Provider response for {candidate_id!r} must be an object.")
        _result_count(adapter, payload)
        responses[candidate_id] = raw
    return responses


def register_thermal_inventory(
    repo_root: Path,
    city_id: str,
    *,
    fetched_at: str,
    responses: dict[str, bytes],
) -> dict[str, object]:
    """Checksum provider metadata and atomically advance the reviewed plan."""
    key = normalize_city_key(city_id)
    try:
        date.fromisoformat(fetched_at)
    except ValueError as exc:
        raise ValueError("fetched_at must be an ISO date.") from exc
    gate = validate_thermal_acquisition_plan(repo_root, key)
    if gate.get("acquisitionEligible") is not True:
        raise ValueError("Thermal plan must be research-eligible before inventory registration.")
    expected = build_thermal_inventory_requests(repo_root, key)
    expected_ids = {str(item["candidateId"]) for item in expected["requests"]}
    if set(responses) != expected_ids:
        raise ValueError("Provider responses must exactly match the planned candidate IDs.")

    city_root = repo_root / "data" / "cities" / key
    thermal_root = city_root / "thermal"
    request_path = thermal_root / "inventory_requests.json"
    if not request_path.is_file() or json.loads(request_path.read_text()) != expected:
        raise ValueError("inventory_requests.json must match deterministic request generation.")
    inventory_path = thermal_root / "scene_inventory.json"
    response_paths = {
        candidate_id: thermal_root / "provider_responses" / f"{candidate_id}.json"
        for candidate_id in sorted(expected_ids)
    }
    existing = [path.relative_to(repo_root).as_posix() for path in [inventory_path, *response_paths.values()] if path.exists()]
    if existing:
        raise FileExistsError(f"Refusing to overwrite thermal inventory artifacts: {existing}")

    request_by_id = {str(item["candidateId"]): item for item in expected["requests"]}
    providers = []
    for candidate_id in sorted(expected_ids):
        raw = responses[candidate_id]
        if not raw or len(raw) > MAX_PROVIDER_RESPONSE_BYTES:
            raise ValueError(f"Provider response for {candidate_id!r} is empty or too large.")
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Provider response for {candidate_id!r} is not JSON.") from exc
        if not isinstance(payload, dict):
            raise ValueError(f"Provider response for {candidate_id!r} must be an object.")
        adapter = str(request_by_id[candidate_id]["adapter"])
        providers.append({
            "candidateId": candidate_id,
            "adapter": adapter,
            "response": response_paths[candidate_id].relative_to(repo_root).as_posix(),
            "responseSha256": _sha256(raw),
            "bytes": len(raw),
            "resultCount": _result_count(adapter, payload),
        })
    inventory = {
        "schemaVersion": 1,
        "cityId": key,
        "fetchedAt": fetched_at,
        "truthStatus": "provider_metadata_not_observations",
        "outputsPromoted": False,
        "boundaryArtifact": expected["boundaryArtifact"],
        "boundarySha256": expected["boundarySha256"],
        "dateWindow": expected["dateWindow"],
        "requestArtifact": request_path.relative_to(repo_root).as_posix(),
        "requestSha256": _sha256(request_path.read_bytes()),
        "providers": providers,
    }
    inventory_bytes = canonical_json_bytes(inventory)
    plan_path = city_root / "metadata" / "thermal_acquisition_plan.json"
    original_plan = plan_path.read_bytes()
    plan = json.loads(original_plan)
    plan["status"] = "inventory_ready"
    plan["sceneInventory"] = {
        "path": inventory_path.relative_to(repo_root).as_posix(),
        "sha256": _sha256(inventory_bytes),
    }

    created: list[Path] = []
    try:
        for candidate_id, target in response_paths.items():
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(responses[candidate_id])
            created.append(target)
        inventory_path.write_bytes(inventory_bytes)
        created.append(inventory_path)
        descriptor, temporary_name = tempfile.mkstemp(prefix=f".{plan_path.name}.", dir=plan_path.parent)
        try:
            with os.fdopen(descriptor, "wb") as stream:
                stream.write(canonical_json_bytes(plan))
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary_name, plan_path)
        finally:
            Path(temporary_name).unlink(missing_ok=True)
        validated = validate_thermal_acquisition_plan(repo_root, key)
        if validated.get("contractValid") is not True or validated.get("status") != "inventory_ready":
            raise RuntimeError(f"Registered thermal inventory failed validation: {validated.get('errors', [])}")
    except Exception:
        plan_path.write_bytes(original_plan)
        for path in reversed(created):
            path.unlink(missing_ok=True)
        raise
    return {"inventory": inventory, "validation": validated}
