#!/usr/bin/env python3
"""Report whether an Earthdata-authenticated ECOSTRESS preflight can run."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path

from core.thermal_inventory import load_provider_granules, resolve_provider_inventory


def check_access(repo_root: Path, city_id: str) -> dict[str, object]:
    inventory = resolve_provider_inventory(repo_root, city_id, "ecostress_l2t_lste_v002")
    granule_count = len(load_provider_granules(inventory)) if inventory is not None else 0
    token_present = bool(os.environ.get("EARTHDATA_TOKEN", "").strip())
    session_login_present = bool(
        os.environ.get("EARTHDATA_USERNAME", "").strip()
        and os.environ.get("EARTHDATA_PASSWORD")
    )
    authentication_ready = session_login_present
    inventory_ready = inventory is not None and granule_count > 0
    return {
        "cityId": city_id,
        "inventoryPath": str(inventory.relative_to(repo_root)) if inventory is not None else None,
        "inventoryExists": inventory is not None,
        "granuleMetadataAvailable": inventory_ready,
        "granuleCount": granule_count,
        "earthdataTokenPresent": token_present,
        "earthdataSessionLoginPresent": session_login_present,
        "authenticationMode": "earthdata_in_memory_session" if session_login_present else None,
        "readyToDownload": inventory_ready and authentication_ready,
        "status": "ready_for_authenticated_download" if inventory_ready and authentication_ready else "blocked_pending_earthdata_login" if inventory_ready else "blocked_pending_inventory",
        "nextStep": "Run the ECOSTRESS downloader with the in-memory Earthdata session; do not persist credentials or cookies." if inventory_ready and authentication_ready else "Provide EARTHDATA_USERNAME and EARTHDATA_PASSWORD only in the process environment; no credentials are stored by the application." if inventory_ready else "Build and register the official ECOSTRESS provider inventory first.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = check_access(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
