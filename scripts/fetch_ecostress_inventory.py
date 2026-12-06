#!/usr/bin/env python3
"""Record official NASA CMR ECOSTRESS L2T granules for a city."""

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
    parser.add_argument("--output", required=True)
    parser.add_argument("--start", default="2024-06-01T00:00:00Z")
    parser.add_argument("--end", default="2024-09-30T23:59:59Z")
    parser.add_argument("--page-size", type=int, default=20)
    args = parser.parse_args()
    params = {"short_name": "ECO_L2T_LSTE", "version": "002", "bounding_box": args.bbox, "temporal": f"{args.start},{args.end}", "page_size": str(args.page_size)}
    url = "https://cmr.earthdata.nasa.gov/search/granules.json?" + urllib.parse.urlencode(params)
    request = urllib.request.Request(url, headers={"User-Agent": "urban-heat-democratization/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        payload = json.load(response)
    output = {"cityId": args.city_id, "provider": "NASA LP DAAC / NASA JPL ECOSTRESS", "product": "ECO_L2T_LSTE.002", "query": params, "granules": payload.get("feed", {}).get("entry", []), "accessNote": "Granule metadata is public; data assets require NASA Earthdata authorization."}
    path = Path(args.output)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": args.city_id, "granules": len(output["granules"]), "output": str(path)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
