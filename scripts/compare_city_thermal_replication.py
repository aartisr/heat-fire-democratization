#!/usr/bin/env python3
"""Compare approved primary and temporal-replication thermal observations."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_replication import compare_thermal_replication


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--replication-metadata", required=True)
    args = parser.parse_args()
    report = compare_thermal_replication(
        Path(__file__).resolve().parents[1],
        args.city_id,
        replication_metadata=Path(args.replication_metadata),
    )
    print(json.dumps(report, indent=2))
    return 0 if report["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
