#!/usr/bin/env python3
"""Fetch and checksum bounded provider metadata for a reviewed city plan."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_inventory_capture import fetch_provider_responses, register_thermal_inventory
from core.thermal_inventory_requests import build_thermal_inventory_requests


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--fetched-at", required=True)
    parser.add_argument("--timeout-seconds", type=float, default=45)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    requests_payload = build_thermal_inventory_requests(root, args.city_id)
    responses = fetch_provider_responses(
        requests_payload, timeout_seconds=args.timeout_seconds,
    )
    result = register_thermal_inventory(
        root, args.city_id, fetched_at=args.fetched_at, responses=responses,
    )
    print(json.dumps({
        "cityId": result["inventory"]["cityId"],
        "status": result["validation"]["status"],
        "providers": [
            {"candidateId": item["candidateId"], "resultCount": item["resultCount"]}
            for item in result["inventory"]["providers"]
        ],
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
