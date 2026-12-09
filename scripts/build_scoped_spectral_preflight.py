#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.scoped_spectral_preflight import build_scoped_spectral_preflight


parser = argparse.ArgumentParser(description="Build a non-promoting scoped spectral release preflight.")
parser.add_argument("--city-id", required=True)
parser.add_argument("--candidate-metadata", required=True, type=Path)
parser.add_argument("--sensitivity-report", required=True, type=Path)
parser.add_argument("--persistence-report", required=True, type=Path)
parser.add_argument("--output", required=True, type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
report = build_scoped_spectral_preflight(
    root, args.city_id,
    candidate_metadata=args.candidate_metadata,
    sensitivity_report=args.sensitivity_report,
    persistence_report=args.persistence_report,
)
output = args.output.resolve() if args.output.is_absolute() else (root / args.output).resolve()
city_root = (root / "data" / "cities" / report["cityId"]).resolve()
if city_root not in output.parents:
    raise SystemExit("Output must remain inside the selected city directory.")
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
print(json.dumps({"cityId": report["cityId"], "status": report["status"], "blockers": [item["id"] for item in report["blockers"]], "outputsPromoted": False}, indent=2))
