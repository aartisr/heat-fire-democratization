#!/usr/bin/env python3
"""Validate a city's registered thermal metadata and NumPy evidence arrays."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np

from core.cities import normalize_city_key


def validate_thermal(repo_root: Path, city_id: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    metadata_path = repo_root / "data" / "cities" / key / "metadata" / "thermal_sources.json"
    errors: list[str] = []
    sources: list[dict[str, object]] = []
    if not metadata_path.exists():
        return {"cityId": key, "valid": False, "sources": 0, "errors": [f"Missing thermal metadata: {metadata_path}"]}
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    for source_id, source in metadata.items():
        relative_file = source.get("file")
        bounds = source.get("bounds_wgs84")
        if not isinstance(relative_file, str):
            errors.append(f"{source_id}: missing file path")
            continue
        if not isinstance(bounds, list) or len(bounds) != 4 or not (bounds[0] < bounds[2] and bounds[1] < bounds[3]):
            errors.append(f"{source_id}: invalid bounds_wgs84")
            continue
        path = repo_root / relative_file
        if not path.exists():
            errors.append(f"{source_id}: missing array {relative_file}")
            continue
        array = np.load(path, mmap_mode="r")
        finite_count = int(np.isfinite(array).sum())
        if array.ndim != 2 or finite_count == 0:
            errors.append(f"{source_id}: array must be a non-empty 2D array with finite values")
        if source.get("truthStatus") not in {"observed", "derived", "observed_derived_union", "observed_derived_composite", "synthetic_fixture"}:
            errors.append(f"{source_id}: invalid truthStatus")
        sources.append({"id": source_id, "shape": list(array.shape), "finitePixelCount": finite_count, "truthStatus": source.get("truthStatus"), "boundsWgs84": bounds})
    return {"cityId": key, "valid": not errors and bool(sources), "sources": len(sources), "errors": errors, "sourceReports": sources}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_thermal(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
