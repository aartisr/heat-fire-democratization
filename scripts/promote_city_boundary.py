#!/usr/bin/env python3
"""Register a promotion-eligible city boundary without overwriting files."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.boundary_registration import register_approved_boundary


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--registered-at", required=True)
    parser.add_argument("--registered-by", required=True)
    args = parser.parse_args()
    result = register_approved_boundary(
        Path(__file__).resolve().parents[1], args.city_id,
        registered_at=args.registered_at, registered_by=args.registered_by,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
