#!/usr/bin/env python3
"""Build a non-decisional spatial cross-check from immutable source receipts."""

from __future__ import annotations

import argparse
from pathlib import Path

from core.boundary_crosscheck import build_boundary_crosscheck
from core.boundary_review_package import canonical_json_bytes


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--candidate-receipt", required=True)
    parser.add_argument("--reference-receipt", required=True)
    parser.add_argument("--compared-at", required=True)
    parser.add_argument("--output")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = (
        Path(args.output).resolve() if args.output else
        root / "data" / "cities" / args.city_id / "metadata" / "boundary_crosscheck_report.json"
    )
    city_root = (root / "data" / "cities" / args.city_id).resolve()
    if city_root not in output.resolve().parents:
        raise ValueError("Cross-check output must remain inside the selected city directory.")
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite cross-check report: {output}")
    report = build_boundary_crosscheck(
        root, args.city_id, Path(args.candidate_receipt).resolve(),
        Path(args.reference_receipt).resolve(), compared_at=args.compared_at,
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("xb") as stream:
        stream.write(canonical_json_bytes(report))
    print(f"Wrote candidate-only boundary cross-check: {output.relative_to(root)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
