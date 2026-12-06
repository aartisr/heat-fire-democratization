#!/usr/bin/env python3
"""Record official NASA CMR MODIS LST granules for a city."""

from __future__ import annotations

import argparse
import json
import urllib.parse
import urllib.request
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--bbox", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--start", default="2024-06-01T00:00:00Z")
    parser.add_argument("--end", default="2024-09-30T23:59:59Z")
    parser.add_argument("--short-name", default="MYD11A2")
    parser.add_argument("--version", default="061")
    parser.add_argument("--page-size", type=int, default=200)
    args = parser.parse_args()
    params = {
        "short_name": args.short_name,
        "version": args.version,
        "bounding_box": args.bbox,
        "temporal": f"{args.start},{args.end}",
        "page_size": str(args.page_size),
    }
    url = "https://cmr.earthdata.nasa.gov/search/granules.json?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": "urban-heat-democratization/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = json.load(response)
    granules = payload.get("feed", {}).get("entry", [])
    result = {
        "cityId": args.city_id,
        "provider": "NASA LP DAAC / MODIS Aqua",
        "product": f"{args.short_name}.{args.version}",
        "query": params,
        "granules": granules,
        "accessNote": "Granule metadata is public; data assets may require NASA Earthdata authorization.",
        "truthStatus": "observed_source_inventory",
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": args.city_id, "granules": len(granules), "output": str(args.output)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
