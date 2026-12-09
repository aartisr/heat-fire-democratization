#!/usr/bin/env python3
"""Validate one city's pre-registration source-research ledger."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.city_source_research import validate_source_research


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_source_research(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 1 if report["status"] == "blocked" else 0


if __name__ == "__main__":
    raise SystemExit(main())
