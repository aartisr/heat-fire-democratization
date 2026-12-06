#!/usr/bin/env python3
from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path


def repo_root() -> Path:
    return Path(__file__).resolve().parents[1]


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Build a live ECOSTRESS bridge payload from official CMR granule metadata plus the app's base thermal surface."
    )
    parser.add_argument("--city-id", required=True, help="Canonical city id registered in the city catalog.")
    parser.add_argument("--output")
    parser.add_argument(
        "--collection-concept-id",
        default="C2076090826-LPCLOUD",
        help="Official CMR collection concept id. Defaults to ECO_L2T_LSTE Version 2 tiled 70 m ECOSTRESS LSTE.",
    )
    parser.add_argument("--time-start", default="2024-01-01T00:00:00Z")
    parser.add_argument("--bbox")
    parser.add_argument("--page-size", default="1")
    parser.add_argument("--timeout-sec", default="45")
    parser.add_argument("--header", action="append", default=[])
    args = parser.parse_args()
    output = args.output or f"data/runtime/live_thermal/providers/{args.city_id}_ecostress_live.json"

    command = [
        sys.executable,
        str(repo_root() / "scripts" / "build_live_thermal_bridge.py"),
        "--city-id", args.city_id,
        "--source-id", "ecostress",
        "--collection-concept-id", args.collection_concept_id,
        "--source-name", "NASA ECOSTRESS live bridge",
        "--provider", "NASA LP DAAC / CMR",
        "--sensor", "ECOSTRESS",
        "--adapter-kind", "ecostress-cmr-granule-bridge",
        "--output", output,
        "--time-start", args.time_start,
        "--page-size", args.page_size,
        "--timeout-sec", args.timeout_sec,
    ]
    if args.bbox:
        command.extend(["--bbox", args.bbox])
    for header in args.header:
        command.extend(["--header", header])
    return subprocess.call(command, cwd=repo_root())


if __name__ == "__main__":
    raise SystemExit(main())
