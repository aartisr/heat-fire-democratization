#!/usr/bin/env python3
"""Fetch a reproducible Planetary Computer inventory for one city."""

from __future__ import annotations

import argparse
import json
import urllib.request
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--bbox", required=True, help="minLng,minLat,maxLng,maxLat")
    parser.add_argument("--output", required=True)
    parser.add_argument("--start", default="2024-06-01T00:00:00Z")
    parser.add_argument("--end", default="2024-09-30T23:59:59Z")
    parser.add_argument("--limit", type=int, default=50)
    args = parser.parse_args()
    bbox = [float(value.strip()) for value in args.bbox.split(",")]
    if len(bbox) != 4:
        raise SystemExit("--bbox requires four comma-separated numbers")
    query = {
        "collections": ["landsat-c2-l2"],
        "bbox": bbox,
        "datetime": f"{args.start}/{args.end}",
        "limit": args.limit,
    }
    request = urllib.request.Request(
        "https://planetarycomputer.microsoft.com/api/stac/v1/search",
        data=json.dumps(query).encode(),
        headers={"Content-Type": "application/json", "User-Agent": "urban-heat-democratization/1.0"},
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = json.load(response)
    features = sorted(payload.get("features", []), key=lambda item: item.get("properties", {}).get("eo:cloud_cover", 999))
    output = {
        "schemaVersion": 1,
        "type": "FeatureCollection",
        "cityId": args.city_id,
        "truthStatus": "provider_metadata_not_observations",
        "outputsPromoted": False,
        "provider": "Microsoft Planetary Computer mirror of USGS/NASA Landsat Collection 2",
        "collection": "landsat-c2-l2",
        "query": query,
        "features": features,
    }
    path = Path(args.output)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": args.city_id, "features": len(features), "output": str(path)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
