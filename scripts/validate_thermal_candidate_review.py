#!/usr/bin/env python3
"""Validate a thermal candidate review dossier and its evidence chain."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_candidate_review import validate_thermal_candidate_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--dossier", required=True, type=Path)
    args = parser.parse_args()
    result = validate_thermal_candidate_review(Path(__file__).resolve().parents[1], args.city_id, args.dossier)
    print(json.dumps(result, indent=2))
    return 0 if result["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
