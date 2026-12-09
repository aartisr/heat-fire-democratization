#!/usr/bin/env python3
"""Validate an independent-sensor review dossier and linked evidence."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.independent_sensor_review import validate_independent_sensor_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    result = validate_independent_sensor_review(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(result, indent=2))
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
