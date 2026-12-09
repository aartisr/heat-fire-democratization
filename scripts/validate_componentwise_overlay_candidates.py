#!/usr/bin/env python3
"""Validate non-promoted component-wise overlay candidates for one city."""

from __future__ import annotations

import argparse
from pathlib import Path
import json

from core.componentwise_overlay_validation import validate_candidates


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--candidate-dir", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    args = parser.parse_args()
    report = validate_candidates(args.city_id, args.candidate_dir, args.boundary)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
