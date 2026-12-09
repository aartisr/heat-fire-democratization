#!/usr/bin/env python3
"""Validate a city boundary promotion decision without promoting files."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.boundary_promotion import validate_boundary_promotion


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_boundary_promotion(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["contractValid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())

