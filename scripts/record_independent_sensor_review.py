#!/usr/bin/env python3
"""Record one accountable independent-sensor review decision."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.independent_sensor_review import record_independent_sensor_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--review-type", required=True)
    parser.add_argument("--decision", required=True, choices=("approved", "rejected"))
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--reviewed-at", required=True)
    parser.add_argument("--evidence", required=True)
    args = parser.parse_args()
    result = record_independent_sensor_review(
        Path(__file__).resolve().parents[1], args.city_id,
        review_type=args.review_type, decision=args.decision,
        reviewer=args.reviewer, reviewed_at=args.reviewed_at, evidence=args.evidence,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
