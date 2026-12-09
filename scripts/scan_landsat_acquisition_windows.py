#!/usr/bin/env python3
"""Rank and diagnose candidate Landsat acquisition windows for a city."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from scripts.diagnose_landsat_coverage import diagnose
from scripts.process_landsat_surface_temperature import load_scene_inventory


def scan(inventory: Path, boundary: Path, *, max_cloud_cover: float, max_scenes: int, output: Path) -> dict[str, object]:
    payload = load_scene_inventory(inventory)
    inventory_hash = hashlib.sha256(inventory.read_bytes()).hexdigest()
    boundary_hash = hashlib.sha256(boundary.read_bytes()).hexdigest()
    candidates = []
    for feature in payload.get("features", []):
        props = feature.get("properties", {})
        cloud = props.get("eo:cloud_cover", props.get("cloud_cover", 100.0))
        try:
            cloud = float(cloud)
        except (TypeError, ValueError):
            continue
        if cloud <= max_cloud_cover:
            candidates.append((cloud, str(feature.get("id"))))
    candidates.sort()
    results = []
    for cloud, scene_id in candidates[:max_scenes]:
        try:
            report = diagnose(inventory, scene_id, boundary)
            report["reportedCloudCover"] = cloud
            results.append(report)
        except Exception as exc:  # keep the scan useful when one provider asset is unavailable
            results.append({"sceneId": scene_id, "reportedCloudCover": cloud, "status": "diagnostic_error", "error": str(exc)})
    # Stable two-pass ordering expresses the contract directly: newest first
    # only breaks equal-coverage ties; QA-valid boundary coverage is primary.
    results.sort(key=lambda item: str(item.get("acquiredAt", "")), reverse=True)
    results.sort(key=lambda item: (
        item.get("status") == "diagnostic_error",
        -float(item.get("validFractionWithinBoundary", -1.0)),
    ))
    for index, item in enumerate(results, start=1):
        item["qaRank"] = index if item.get("status") != "diagnostic_error" else None
    result = {
        "schemaVersion": 1,
        "cityId": payload.get("cityId"),
        "status": "diagnostic",
        "inventory": str(inventory),
        "inventorySha256": inventory_hash,
        "boundary": str(boundary),
        "boundarySha256": boundary_hash,
        "truthStatus": "qa_diagnostic_not_observation",
        "outputsPromoted": False,
        "maxCloudCover": max_cloud_cover,
        "candidateCount": len(candidates),
        "scannedCount": len(results),
        "scenes": results,
        "rankingPolicy": "qa_valid_boundary_coverage_then_recency",
        "interpretation": "Ranked acquisition-window diagnostics only; metadata cloud cover only limits the scan and no scene is promoted automatically.",
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--max-cloud-cover", type=float, default=25.0)
    parser.add_argument("--max-scenes", type=int, default=12)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    result = scan(args.inventory, args.boundary, max_cloud_cover=args.max_cloud_cover, max_scenes=args.max_scenes, output=args.output)
    print(json.dumps({"candidateCount": result["candidateCount"], "scannedCount": result["scannedCount"], "output": str(args.output)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
