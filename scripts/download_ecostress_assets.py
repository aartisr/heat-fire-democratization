#!/usr/bin/env python3
"""Download selected authenticated ECOSTRESS L2T assets without storing credentials."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import urllib.request
from pathlib import Path


ASSET_SUFFIXES = ("_LST.tif", "_QC.tif", "_cloud.tif", "_water.tif")


def _asset_links(granule: dict) -> dict[str, str]:
    result = {}
    for link in granule.get("links", []):
        title = str(link.get("title", ""))
        href = link.get("href")
        if not href:
            continue
        for suffix in ASSET_SUFFIXES:
            if title.endswith(suffix):
                result[suffix.removeprefix("_").removesuffix(".tif").lower()] = str(href)
    missing = [suffix for suffix in ASSET_SUFFIXES if suffix.removeprefix("_").removesuffix(".tif").lower() not in result]
    if missing:
        raise ValueError(f"Granule {granule.get('producer_granule_id')} is missing assets: {missing}")
    return result


def download(inventory: Path, granule_ids: list[str], output_dir: Path) -> dict[str, object]:
    # Tokens copied from terminals or password managers can carry a trailing
    # newline/CRLF. Strip surrounding whitespace before building the header;
    # never write the normalized token to disk or logs.
    token = os.environ.get("EARTHDATA_TOKEN", "").strip()
    if not token:
        raise RuntimeError("EARTHDATA_TOKEN is not set in this process. Export it in the same terminal before running.")
    payload = json.loads(inventory.read_text(encoding="utf-8"))
    by_id = {str(item.get("producer_granule_id")): item for item in payload.get("granules", [])}
    output_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for granule_id in granule_ids:
        granule = by_id.get(granule_id)
        if granule is None:
            raise ValueError(f"Granule not found in inventory: {granule_id}")
        links = _asset_links(granule)
        files = []
        for kind, href in links.items():
            target = output_dir / f"{granule_id}_{kind}.tif"
            request = urllib.request.Request(href, headers={"Authorization": f"Bearer {token}", "User-Agent": "urban-heat-democratization/1.0"})
            with urllib.request.urlopen(request, timeout=180) as response, target.open("wb") as stream:
                while chunk := response.read(1024 * 1024):
                    stream.write(chunk)
            digest = hashlib.sha256(target.read_bytes()).hexdigest()
            files.append({"kind": kind, "path": str(target), "sha256": digest})
        results.append({"granuleId": granule_id, "timeStart": granule.get("time_start"), "files": files})
    return {"status": "downloaded_for_processing", "granules": results, "tokenStored": False, "truthStatus": "raw_provider_assets"}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True, type=Path)
    parser.add_argument("--granule-id", action="append", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--manifest-output", required=True, type=Path)
    args = parser.parse_args()
    manifest = download(args.inventory, args.granule_id, args.output_dir)
    args.manifest_output.parent.mkdir(parents=True, exist_ok=True)
    args.manifest_output.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": manifest["status"], "granules": len(manifest["granules"]), "tokenStored": False}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
