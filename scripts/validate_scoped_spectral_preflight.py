#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.scoped_spectral_preflight import validate_scoped_spectral_preflight


parser = argparse.ArgumentParser(description="Validate a scoped spectral release preflight.")
parser.add_argument("--city-id", required=True)
parser.add_argument("--report", required=True, type=Path)
args = parser.parse_args()
result = validate_scoped_spectral_preflight(Path(__file__).resolve().parents[1], args.city_id, args.report)
print(json.dumps(result, indent=2))
raise SystemExit(0 if result["valid"] else 1)
