#!/usr/bin/env python3
"""Download selected MODIS HDF assets without storing Earthdata credentials."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import urllib.request
from pathlib import Path


def data_link(granule: dict) -> str:
    for link in granule.get("links", []):
        href = str(link.get("href", ""))
        title = str(link.get("title", ""))
        if href.lower().endswith((".hdf", ".hdf5")) or title.lower().endswith((".hdf", ".hdf5")):
            return href
    raise ValueError(f"No HDF data link found for {granule.get('producer_granule_id')}")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--manifest-output", required=True, type=Path)
    parser.add_argument("--granule-id", action="append")
    args = parser.parse_args()
    token = os.environ.get("EARTHDATA_TOKEN", "").strip()
    if not token:
        raise RuntimeError("EARTHDATA_TOKEN is not set in this process. Export it in the same terminal before running.")
    inventory = json.loads(args.inventory.read_text(encoding="utf-8"))
    granules = inventory.get("granules", [])
    wanted = set(args.granule_id or [str(g.get("producer_granule_id")) for g in granules])
    selected = [g for g in granules if str(g.get("producer_granule_id")) in wanted]
    missing = wanted - {str(g.get("producer_granule_id")) for g in selected}
    if missing:
        raise ValueError(f"Granules not found in inventory: {sorted(missing)}")
    args.output_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for granule in selected:
        granule_id = str(granule["producer_granule_id"])
        target = args.output_dir / f"{granule_id}.hdf"
        request = urllib.request.Request(
            data_link(granule),
            headers={"Authorization": f"Bearer {token}", "User-Agent": "urban-heat-democratization/1.0"},
        )
        with urllib.request.urlopen(request, timeout=300) as response, target.open("wb") as stream:
            while chunk := response.read(1024 * 1024):
                stream.write(chunk)
        results.append({
            "granuleId": granule_id,
            "timeStart": granule.get("time_start"),
            "path": str(target),
            "sha256": hashlib.sha256(target.read_bytes()).hexdigest(),
        })
    manifest = {"status": "downloaded_for_processing", "product": inventory.get("product"), "granules": results, "tokenStored": False, "truthStatus": "raw_provider_assets"}
    args.manifest_output.parent.mkdir(parents=True, exist_ok=True)
    args.manifest_output.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": manifest["status"], "granules": len(results), "tokenStored": False}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
