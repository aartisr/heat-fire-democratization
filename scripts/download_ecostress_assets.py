#!/usr/bin/env python3
"""Download selected authenticated ECOSTRESS L2T assets without storing credentials."""

from __future__ import annotations

import argparse
import http.cookiejar
import json
import os
import urllib.request
from pathlib import Path
from urllib.parse import urlparse

from core.ecostress_acquisition import file_sha256, validate_ecostress_selection
from core.thermal_inventory import load_provider_granules, resolve_provider_inventory


ASSET_SUFFIXES = ("_LST.tif", "_QC.tif", "_cloud.tif", "_water.tif")
SOURCE_HOSTS = frozenset({"data.lpdaac.earthdatacloud.nasa.gov"})
SIGNED_HOST_SUFFIXES = (".cloudfront.net", ".amazonaws.com")


def _earthdata_opener() -> urllib.request.OpenerDirector:
    """Create an in-memory EDL Basic/OAuth session with an in-memory cookie jar."""
    username = os.environ.get("EARTHDATA_USERNAME", "").strip()
    password = os.environ.get("EARTHDATA_PASSWORD", "")
    if not username or not password:
        raise RuntimeError(
            "EARTHDATA_USERNAME and EARTHDATA_PASSWORD must be set in this process. "
            "Credentials and session cookies are never written by this downloader."
        )
    manager = urllib.request.HTTPPasswordMgrWithDefaultRealm()
    # The Basic authorization handler responds only to an EDL challenge for
    # this exact host. It does not attach credentials to LP DAAC or CloudFront.
    manager.add_password(
        None, "https://urs.earthdata.nasa.gov", username, password,
    )
    return urllib.request.build_opener(
        urllib.request.HTTPBasicAuthHandler(manager),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
    )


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


def _download_asset(
    href: str, target: Path, opener: urllib.request.OpenerDirector,
) -> tuple[str, bool]:
    """Download atomically; reuse only complete files from an earlier attempt."""
    receipt = target.with_suffix(f"{target.suffix}.sha256")
    if target.is_file() and receipt.is_file() and target.stat().st_size > 0:
        recorded = receipt.read_text(encoding="ascii").strip()
        if len(recorded) == 64 and file_sha256(target) == recorded:
            return recorded, True
    partial = target.with_suffix(f"{target.suffix}.part")
    source_host = (urlparse(href).hostname or "").lower()
    if source_host not in SOURCE_HOSTS:
        raise ValueError(f"Refusing unregistered ECOSTRESS download host: {source_host}")
    request = urllib.request.Request(
        href,
        headers={"User-Agent": "urban-heat-democratization/1.0"},
    )
    try:
        with opener.open(request, timeout=180) as response, partial.open("wb") as stream:
            final_host = (urlparse(response.url).hostname or "").lower()
            if final_host not in SOURCE_HOSTS and not any(
                final_host.endswith(suffix) for suffix in SIGNED_HOST_SUFFIXES
            ):
                raise PermissionError(f"Refusing unexpected ECOSTRESS response host: {final_host}")
            while chunk := response.read(1024 * 1024):
                stream.write(chunk)
        if partial.stat().st_size == 0:
            raise ValueError(f"Provider returned an empty asset for {target.name}")
        partial.replace(target)
    except Exception:
        partial.unlink(missing_ok=True)
        raise
    digest = file_sha256(target)
    receipt_partial = receipt.with_suffix(f"{receipt.suffix}.part")
    receipt_partial.write_text(digest + "\n", encoding="ascii")
    receipt_partial.replace(receipt)
    return digest, False


def download(
    inventory: Path,
    granule_ids: list[str],
    output_dir: Path,
    *,
    city_id: str | None = None,
    selection_sha256: str | None = None,
    captured_at: str | None = None,
) -> dict[str, object]:
    opener = _earthdata_opener()
    by_id = {str(item.get("producer_granule_id")): item for item in load_provider_granules(inventory)}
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
            digest, reused = _download_asset(href, target, opener)
            files.append({"kind": kind, "path": str(target), "sha256": digest, "reused": reused})
        results.append({"granuleId": granule_id, "timeStart": granule.get("time_start"), "files": files})
    manifest: dict[str, object] = {
        "status": "downloaded_for_processing",
        "granules": results,
        "tokenStored": False,
        "authenticationMode": "earthdata_in_memory_session",
        "truthStatus": "raw_provider_assets",
    }
    if city_id is not None:
        manifest.update({
            "schemaVersion": 2,
            "cityId": city_id,
            "providerAdapter": "ecostress_l2t_lste_v002",
            "selectionSha256": selection_sha256,
            "capturedAt": captured_at,
            "outputsPromoted": False,
        })
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--inventory", type=Path)
    parser.add_argument("--selection-plan", type=Path)
    parser.add_argument("--overpass-index", type=int)
    parser.add_argument("--granule-id", action="append")
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--manifest-output", required=True, type=Path)
    args = parser.parse_args()
    repo_root = Path(__file__).resolve().parents[1]
    selection_sha256 = None
    captured_at = None
    granule_ids = args.granule_id or []
    inventory = args.inventory or resolve_provider_inventory(repo_root, args.city_id, "ecostress_l2t_lste_v002")
    if args.selection_plan is not None:
        if args.overpass_index is None:
            raise SystemExit("--overpass-index is required with --selection-plan; overpasses must be processed separately")
        validation = validate_ecostress_selection(repo_root, args.city_id, args.selection_plan)
        if not validation["contractValid"]:
            raise SystemExit("Invalid ECOSTRESS selection: " + "; ".join(validation["errors"]))
        try:
            overpass = validation["overpasses"][args.overpass_index]
        except IndexError:
            raise SystemExit(f"Overpass index {args.overpass_index} is outside the selected plan") from None
        granule_ids = overpass["granuleIds"]
        captured_at = overpass["capturedAt"]
        selection_sha256 = validation["selectionSha256"]
        inventory = Path(str(validation["inventoryPath"]))
    if not granule_ids:
        raise SystemExit("Provide --selection-plan/--overpass-index or at least one --granule-id")
    if inventory is None:
        raise SystemExit(f"No registered ECOSTRESS inventory is available for {args.city_id}")
    manifest = download(
        inventory,
        granule_ids,
        args.output_dir,
        city_id=args.city_id,
        selection_sha256=selection_sha256,
        captured_at=captured_at,
    )
    args.manifest_output.parent.mkdir(parents=True, exist_ok=True)
    args.manifest_output.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"status": manifest["status"], "granules": len(manifest["granules"]), "tokenStored": False}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
