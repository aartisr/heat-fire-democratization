#!/usr/bin/env python3
"""Validate a city boundary artifact against the shared city catalog."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

from core.cities import get_city_profile, normalize_city_key


def coordinates(node: Any):
    if isinstance(node, list):
        if len(node) >= 2 and all(isinstance(value, (int, float)) for value in node[:2]):
            yield float(node[0]), float(node[1])
        else:
            for child in node:
                yield from coordinates(child)


def validate_boundary(repo_root: Path, city_id: str, relative_path: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    profile = get_city_profile(key)
    path = (repo_root / relative_path).resolve()
    if not path.exists():
        return {"cityId": key, "valid": False, "errors": [f"Boundary file does not exist: {relative_path}"], "features": 0}

    payload = json.loads(path.read_text(encoding="utf-8"))
    errors: list[str] = []
    if payload.get("type") == "Feature":
        features = [payload]
    elif payload.get("type") == "FeatureCollection":
        features = payload.get("features") or []
    else:
        features = []
        errors.append("Boundary must be a GeoJSON Feature or FeatureCollection.")

    points = [point for feature in features for point in coordinates((feature.get("geometry") or {}).get("coordinates"))]
    if not features:
        errors.append("Boundary contains no features.")
    if not points:
        errors.append("Boundary contains no numeric coordinates.")

    bounds = profile.expected_bounds
    observed = None
    if points:
        observed = [min(point[0] for point in points), min(point[1] for point in points), max(point[0] for point in points), max(point[1] for point in points)]
        if bounds and not (bounds[0] <= observed[0] <= observed[2] <= bounds[2] and bounds[1] <= observed[1] <= observed[3] <= bounds[3]):
            errors.append(f"Observed boundary bounds {observed} exceed catalog envelope {list(bounds)}.")

    names = sorted({str((feature.get("properties") or {}).get("boroname")) for feature in features if (feature.get("properties") or {}).get("boroname")})
    return {
        "cityId": key,
        "valid": not errors,
        "errors": errors,
        "features": len(features),
        "geometryTypes": sorted({str((feature.get("geometry") or {}).get("type")) for feature in features}),
        "namedFeatures": names,
        "observedBoundsWgs84": observed,
        "catalogBoundsWgs84": list(bounds) if bounds else None,
        "crs": "EPSG:4326",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--path", required=True, help="Repository-relative GeoJSON path")
    args = parser.parse_args()
    report = validate_boundary(Path(__file__).resolve().parents[1], args.city_id, args.path)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
