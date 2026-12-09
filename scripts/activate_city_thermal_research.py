#!/usr/bin/env python3
"""Activate city thermal research after local date-window review."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_research_activation import activate_thermal_research


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--start", required=True)
    parser.add_argument("--end", required=True)
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--reviewed-at", required=True)
    parser.add_argument("--evidence", required=True)
    args = parser.parse_args()
    result = activate_thermal_research(
        Path(__file__).resolve().parents[1], args.city_id,
        start=args.start, end=args.end, reviewer=args.reviewer,
        reviewed_at=args.reviewed_at, evidence=args.evidence,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
