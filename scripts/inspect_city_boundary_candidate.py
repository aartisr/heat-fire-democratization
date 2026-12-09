#!/usr/bin/env python3
"""Inspect and optionally convert a quarantined city boundary candidate."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.boundary_candidate import inspect_boundary_candidate


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--input", required=True)
    parser.add_argument("--expected-area-km2", type=float)
    parser.add_argument("--area-tolerance-pct", type=float, default=5.0)
    parser.add_argument(
        "--repair-invalid", action="store_true",
        help="Create a review-only make_valid candidate while preserving the immutable source.",
    )
    parser.add_argument("--geojson-output", help="Optional candidate-only converted output")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    report, payload = inspect_boundary_candidate(
        root,
        args.city_id,
        Path(args.input).resolve(),
        expected_area_km2=args.expected_area_km2,
        area_tolerance_pct=args.area_tolerance_pct,
        repair_invalid=args.repair_invalid,
    )
    if args.geojson_output and report["valid"] and payload is not None:
        output = Path(args.geojson_output).resolve()
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        report["candidateGeojsonOutput"] = str(output)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
