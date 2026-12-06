#!/usr/bin/env python3
"""Rank and diagnose candidate Landsat acquisition windows for a city."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from scripts.diagnose_landsat_coverage import diagnose


def scan(inventory: Path, boundary: Path, *, max_cloud_cover: float, max_scenes: int, output: Path) -> dict[str, object]:
    payload = json.loads(inventory.read_text(encoding="utf-8"))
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
    result = {
        "status": "diagnostic",
        "inventory": str(inventory),
        "maxCloudCover": max_cloud_cover,
        "candidateCount": len(candidates),
        "scannedCount": len(results),
        "scenes": results,
        "interpretation": "Ranked acquisition-window diagnostics only; no scene is promoted automatically.",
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
