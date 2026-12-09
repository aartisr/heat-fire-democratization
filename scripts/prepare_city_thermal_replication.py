#!/usr/bin/env python3
"""Prepare one checksum-bound, non-promoted thermal replication plan."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_replication import prepare_thermal_replication_plan


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--reviewed-at", required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    print(json.dumps(prepare_thermal_replication_plan(
        root, args.city_id, reviewer=args.reviewer, reviewed_at=args.reviewed_at
    ), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
