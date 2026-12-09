#!/usr/bin/env python3
"""Validate one non-promoted thermal candidate against the shared contract."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_candidate import validate_thermal_candidate


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--metadata", required=True, type=Path)
    args = parser.parse_args()
    report = validate_thermal_candidate(Path(__file__).resolve().parents[1], args.city_id, args.metadata)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
