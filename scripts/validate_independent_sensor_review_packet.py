#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.independent_sensor_review_packet import validate_review_packet


parser = argparse.ArgumentParser(description="Validate an independent-sensor reviewer packet.")
parser.add_argument("--city-id", required=True)
args = parser.parse_args()
result = validate_review_packet(Path(__file__).resolve().parents[1], args.city_id)
print(json.dumps(result, indent=2))
raise SystemExit(0 if result["valid"] else 1)
