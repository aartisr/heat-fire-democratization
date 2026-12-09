#!/usr/bin/env python3
"""Prepare a candidate-only boundary review package; never promote it."""

from __future__ import annotations

import argparse
from pathlib import Path

from core.boundary_review_package import (
    canonical_json_bytes,
    prepare_boundary_review_package,
    prepare_boundary_review_package_from_receipt,
)


def _write_new(root: Path, relative_path: str, payload: object, *, replace_blocked: bool = False) -> None:
    path = root / relative_path
    if path.exists() and not replace_blocked:
        raise FileExistsError(f"Refusing to overwrite existing review artifact: {relative_path}")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(canonical_json_bytes(payload))


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--source-receipt")
    source.add_argument("--input")
    parser.add_argument("--source-url")
    parser.add_argument("--publisher")
    parser.add_argument("--reuse-terms")
    parser.add_argument("--retrieved-at")
    parser.add_argument("--authority", required=True)
    parser.add_argument("--dataset-version", required=True)
    parser.add_argument("--crosscheck-url", required=True)
    parser.add_argument("--crosschecked-at", required=True)
    parser.add_argument("--expected-area-km2", required=True, type=float)
    parser.add_argument("--area-tolerance-pct", type=float, default=5.0)
    parser.add_argument("--reviewer", default="unassigned")
    parser.add_argument(
        "--repair-invalid", action="store_true",
        help="Prepare an explicitly repaired, review-only candidate; never alters the source.",
    )
    parser.add_argument(
        "--replace-blocked-record",
        action="store_true",
        help="Allow replacing only the city's existing blocked promotion record.",
    )
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    common = {
        "authority": args.authority, "dataset_version": args.dataset_version,
        "crosscheck_url": args.crosscheck_url, "crosschecked_at": args.crosschecked_at,
        "expected_area_km2": args.expected_area_km2,
        "area_tolerance_pct": args.area_tolerance_pct, "reviewer": args.reviewer,
        "repair_invalid": args.repair_invalid,
    }
    if args.source_receipt:
        package = prepare_boundary_review_package_from_receipt(
            root, args.city_id, Path(args.source_receipt).resolve(), **common,
        )
    else:
        missing = [
            name for name in ("source_url", "publisher", "reuse_terms", "retrieved_at")
            if not getattr(args, name)
        ]
        if missing:
            parser.error(f"--input requires source metadata: {', '.join(missing)}")
        package = prepare_boundary_review_package(
            root, args.city_id, Path(args.input).resolve(),
            source_url=args.source_url, publisher=args.publisher,
            reuse_terms=args.reuse_terms, retrieved_at=args.retrieved_at,
            **common,
        )
    promotion = root / package.promotion_path
    if promotion.exists() and args.replace_blocked_record:
        import json
        existing = json.loads(promotion.read_text(encoding="utf-8"))
        if not isinstance(existing, dict) or existing.get("status") != "blocked":
            raise FileExistsError("Only an existing blocked promotion record may be replaced.")
    planned = [root / package.derived_path, root / package.report_path]
    if promotion.exists() and not args.replace_blocked_record:
        planned.append(promotion)
    existing_outputs = [path.relative_to(root).as_posix() for path in planned if path.exists()]
    if existing_outputs:
        raise FileExistsError(f"Refusing to partially overwrite review package: {existing_outputs}")
    _write_new(root, package.derived_path, package.derived_geojson)
    _write_new(root, package.report_path, package.candidate_report)
    _write_new(
        root, package.promotion_path, package.promotion_record,
        replace_blocked=args.replace_blocked_record,
    )
    print(f"Prepared pending-review boundary package for {package.city_id}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
