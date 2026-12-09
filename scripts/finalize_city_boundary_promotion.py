#!/usr/bin/env python3
"""Finalize boundary promotion after all independent reviews are approved."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.boundary_review_decisions import finalize_boundary_promotion


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    result = finalize_boundary_promotion(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
