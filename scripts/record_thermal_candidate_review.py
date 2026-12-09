#!/usr/bin/env python3
"""Record one final thermal candidate review decision."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_candidate_review import REVIEW_GATES, record_thermal_candidate_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--review-type", choices=REVIEW_GATES, required=True)
    parser.add_argument("--decision", choices=("approved", "rejected"), required=True)
    parser.add_argument("--reviewer", required=True)
    parser.add_argument("--reviewed-at", required=True)
    parser.add_argument("--evidence", required=True)
    args = parser.parse_args()
    result = record_thermal_candidate_review(
        Path(__file__).resolve().parents[1], args.city_id,
        review_type=args.review_type, decision=args.decision,
        reviewer=args.reviewer, reviewed_at=args.reviewed_at, evidence=args.evidence,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
