#!/usr/bin/env python3
"""Validate a city-neutral ECOSTRESS selection before authenticated work."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.ecostress_acquisition import validate_ecostress_selection


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--selection-plan", required=True, type=Path)
    args = parser.parse_args()
    result = validate_ecostress_selection(
        Path(__file__).resolve().parents[1], args.city_id, args.selection_plan,
    )
    print(json.dumps(result, indent=2, default=str))
    return 0 if result["contractValid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
