#!/usr/bin/env python3
"""Report whether an Earthdata-authenticated ECOSTRESS preflight can run."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path


def check_access(repo_root: Path, city_id: str) -> dict[str, object]:
    inventory = repo_root / "data" / "cities" / city_id / "thermal" / "ecostress_summer_2024_granule_inventory.json"
    token_present = bool(os.environ.get("EARTHDATA_TOKEN"))
    return {
        "cityId": city_id,
        "inventoryExists": inventory.exists(),
        "granuleMetadataAvailable": inventory.exists(),
        "earthdataTokenPresent": token_present,
        "readyToDownload": inventory.exists() and token_present,
        "status": "ready_for_authenticated_download" if inventory.exists() and token_present else "blocked_pending_earthdata_token",
        "nextStep": "Run the ECOSTRESS processor with EARTHDATA_TOKEN set; do not commit the token." if inventory.exists() and token_present else "Provide EARTHDATA_TOKEN in the process environment; no token is stored in the repository.",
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
