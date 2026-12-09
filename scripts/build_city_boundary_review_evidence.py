#!/usr/bin/env python3
"""Assemble a reviewer-ready, non-decisional boundary evidence dossier."""

from __future__ import annotations

import argparse
from pathlib import Path

from core.boundary_review_evidence import build_boundary_review_evidence
from core.boundary_review_package import canonical_json_bytes


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--generated-at", required=True)
    parser.add_argument("--legal-reference-receipt", action="append", required=True)
    parser.add_argument("--output")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = (
        Path(args.output).resolve() if args.output else
        root / "data" / "cities" / args.city_id / "metadata" / "boundary_review_evidence.json"
    )
    city_root = (root / "data" / "cities" / args.city_id).resolve()
    if city_root not in output.resolve().parents:
        raise ValueError("Review evidence output must remain inside the selected city directory.")
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite review evidence: {output}")
    report = build_boundary_review_evidence(
        root, args.city_id, generated_at=args.generated_at,
        legal_reference_receipts=[Path(value).resolve() for value in args.legal_reference_receipt],
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("xb") as stream:
        stream.write(canonical_json_bytes(report))
    print(f"Wrote pending boundary review evidence: {output.relative_to(root)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
