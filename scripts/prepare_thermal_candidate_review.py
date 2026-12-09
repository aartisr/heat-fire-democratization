#!/usr/bin/env python3
"""Create a deterministic, non-promoting thermal candidate review dossier."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.thermal_candidate_review import build_thermal_candidate_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--candidate-metadata", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    if args.output.exists():
        raise SystemExit(f"Refusing to overwrite existing review dossier: {args.output}")
    root = Path(__file__).resolve().parents[1]
    dossier = build_thermal_candidate_review(root, args.city_id, args.candidate_metadata)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(dossier, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": dossier["cityId"], "status": dossier["status"], "output": str(args.output)}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
