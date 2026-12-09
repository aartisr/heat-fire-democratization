#!/usr/bin/env python3
"""Preflight official Landsat assets before starting a thermal download.

This is deliberately separate from processing: a valid STAC record does not
guarantee that the linked raster is anonymously readable in the current
environment. The command reports that distinction without changing the city
package or silently falling back to another source.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

try:
    from scripts.process_landsat_surface_temperature import load_scene
except ModuleNotFoundError:  # direct `python scripts/...` invocation
    from process_landsat_surface_temperature import load_scene


def inspect_asset(url: str, timeout: int = 20) -> dict[str, Any]:
    request = Request(url, method="HEAD", headers={"User-Agent": "urban-heat-democratization/1.0"})
    try:
        with urlopen(request, timeout=timeout) as response:
            content_type = response.headers.get("Content-Type", "")
            return {
                "url": url,
                "status": response.status,
                "finalUrl": response.geturl(),
                "contentType": content_type,
                "readable": response.status < 400 and "html" not in content_type.lower(),
            }
    except HTTPError as error:
        return {"url": url, "status": error.code, "finalUrl": error.geturl(), "readable": False, "error": str(error)}
    except URLError as error:
        return {"url": url, "status": None, "finalUrl": None, "readable": False, "error": str(error.reason)}


def check_scene(inventory: Path, scene_id: str) -> dict[str, Any]:
    scene = load_scene(inventory, scene_id)
    assets = scene.get("assets", {})
    urls = {key: assets[key]["href"] for key in ("lwir11", "qa_pixel", "qa_radsat") if assets.get(key, {}).get("href")}
    checks = {key: inspect_asset(url) for key, url in urls.items()}
    readable = len(urls) == 3 and all(item["readable"] for item in checks.values())
    return {"sceneId": scene_id, "readable": readable, "assets": checks}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", default="data/cities/new-york-city/thermal/landsat_summer_2024_scene_inventory.json")
    parser.add_argument("--scene-id", required=True)
    args = parser.parse_args()
    result = check_scene(Path(args.inventory), args.scene_id)
    print(json.dumps(result, indent=2))
    return 0 if result["readable"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
