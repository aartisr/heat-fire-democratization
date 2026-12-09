"""Generate non-executing thermal inventory requests from reviewed contracts."""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path

from .boundary_review_package import canonical_json_bytes
from .cities import normalize_city_key, resolve_boundary_path, validate_boundary_bounds
from .thermal_acquisition_plan import validate_thermal_acquisition_plan


def _request_for(adapter: str, bbox: list[float], start: str, end: str) -> dict[str, object]:
    if adapter == "landsat_c2_l2_st":
        return {
            "method": "POST",
            "url": "https://landsatlook.usgs.gov/stac-server/search",
            "body": {
                "collections": ["landsat-c2l2-st"],
                "bbox": bbox,
                "datetime": f"{start}T00:00:00Z/{end}T23:59:59Z",
                "limit": 100,
            },
        }
    if adapter == "ecostress_l2t_lste_v002":
        return {
            "method": "GET",
            "url": "https://cmr.earthdata.nasa.gov/search/granules.json",
            "query": {
                "short_name": "ECO_L2T_LSTE",
                "version": "002",
                "bounding_box": ",".join(f"{value:.8f}" for value in bbox),
                "temporal": f"{start}T00:00:00Z,{end}T23:59:59Z",
                "page_size": 200,
            },
        }
    raise ValueError(f"No inventory request adapter is registered for {adapter!r}.")


def build_thermal_inventory_requests(repo_root: Path, city_id: str) -> dict[str, object]:
    """Build deterministic provider requests without contacting any provider."""
    key = normalize_city_key(city_id)
    gate = validate_thermal_acquisition_plan(repo_root, key)
    if gate.get("contractValid") is not True or gate.get("status") not in {
        "research", "inventory_ready", "processing_approved",
    }:
        detail = "; ".join(str(item) for item in gate.get("errors", [])) or str(gate.get("status"))
        raise ValueError(f"Thermal acquisition is not eligible: {detail}")
    plan_path = repo_root / "data" / "cities" / key / "metadata" / "thermal_acquisition_plan.json"
    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    boundary_path = resolve_boundary_path(key, repo_root=repo_root, validate_bounds=True)
    if boundary_path is None:
        raise ValueError("A checksum-registered canonical boundary is required for inventory requests.")
    boundary = json.loads(boundary_path.read_text(encoding="utf-8"))
    bbox = list(validate_boundary_bounds(key, boundary))
    date_window = plan["discoveryPolicy"]["dateWindow"]
    requests = [
        {
            "candidateId": candidate["id"],
            "role": candidate["role"],
            "adapter": candidate["adapter"],
            "request": _request_for(candidate["adapter"], bbox, date_window["start"], date_window["end"]),
        }
        for candidate in plan["candidates"]
    ]
    return {
        "schemaVersion": 1,
        "cityId": key,
        "truthStatus": "inventory_requests_not_observations",
        "outputsPromoted": False,
        "boundaryArtifact": boundary_path.relative_to(repo_root).as_posix(),
        "boundarySha256": sha256(boundary_path.read_bytes()).hexdigest(),
        "dateWindow": date_window,
        "rankingPolicy": plan["discoveryPolicy"]["rankBy"],
        "requests": requests,
    }


def inventory_request_bytes(repo_root: Path, city_id: str) -> bytes:
    return canonical_json_bytes(build_thermal_inventory_requests(repo_root, city_id))
