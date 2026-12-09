#!/usr/bin/env python3
"""Select one catalog-configured legal study geography for a city."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.jurisdiction_selection import select_city_jurisdiction


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--jurisdiction-id", required=True)
    parser.add_argument("--authority", required=True)
    parser.add_argument("--notification-or-dataset-version", required=True)
    parser.add_argument("--effective-date", required=True)
    parser.add_argument("--source-url", required=True)
    parser.add_argument("--reuse-terms", required=True)
    parser.add_argument("--source-crs", required=True)
    parser.add_argument("--decision-notes", required=True)
    args = parser.parse_args()
    result = select_city_jurisdiction(
        Path(__file__).resolve().parents[1], args.city_id,
        jurisdiction_id=args.jurisdiction_id, authority=args.authority,
        notification_or_dataset_version=args.notification_or_dataset_version,
        effective_date=args.effective_date, source_url=args.source_url,
        reuse_terms=args.reuse_terms, source_crs=args.source_crs,
        decision_notes=args.decision_notes,
    )
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
