"""Shared integrity gate for thermal raster processing inputs."""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path
from typing import Any

from .cities import normalize_city_key


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def validate_qa_bound_processing_inputs(
    repo_root: Path,
    city_id: str,
    *,
    inventory_path: Path,
    boundary_path: Path,
    expected_qa_sha256: str,
) -> dict[str, Any]:
    """Require processing to use the exact inventory and boundary reviewed by QA."""
    root = repo_root.resolve()
    key = normalize_city_key(city_id)
    city_root = (root / "data" / "cities" / key).resolve()
    qa_path = city_root / "thermal" / "qa" / "landsat_boundary_qa.json"
    if not qa_path.is_file() or _digest(qa_path) != expected_qa_sha256:
        raise ValueError("The checksum-bound thermal QA report is missing or has drifted.")
    qa = json.loads(qa_path.read_text(encoding="utf-8"))
    expected_inventory = (root / str(qa.get("inventory", ""))).resolve()
    expected_boundary = (root / str(qa.get("boundary", ""))).resolve()
    if city_root not in expected_inventory.parents or city_root not in expected_boundary.parents:
        raise ValueError("Thermal QA inputs resolve outside the selected city root.")
    if inventory_path.resolve() != expected_inventory or boundary_path.resolve() != expected_boundary:
        raise ValueError("Processing inputs do not match the inventory and boundary reviewed by thermal QA.")
    if not expected_inventory.is_file() or _digest(expected_inventory) != qa.get("inventorySha256"):
        raise ValueError("The QA-bound scene inventory is missing or has drifted.")
    if not expected_boundary.is_file() or _digest(expected_boundary) != qa.get("boundarySha256"):
        raise ValueError("The QA-bound city boundary is missing or has drifted.")
    return {
        "cityId": key,
        "qaReport": str(qa_path.relative_to(root)),
        "qaReportSha256": expected_qa_sha256,
        "inventory": str(expected_inventory.relative_to(root)),
        "inventorySha256": qa["inventorySha256"],
        "boundary": str(expected_boundary.relative_to(root)),
        "boundarySha256": qa["boundarySha256"],
    }
