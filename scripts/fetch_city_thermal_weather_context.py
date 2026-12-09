#!/usr/bin/env python3
from __future__ import annotations

import argparse, json
from pathlib import Path
from core.thermal_weather_context import capture_power_context

parser = argparse.ArgumentParser()
parser.add_argument("--city-id", required=True)
parser.add_argument("--start", required=True)
parser.add_argument("--end", required=True)
parser.add_argument("--fetched-at", required=True)
parser.add_argument("--output", required=True, type=Path)
args = parser.parse_args()
result = capture_power_context(Path(__file__).resolve().parents[1], args.city_id, start=args.start, end=args.end, fetched_at=args.fetched_at, output=args.output)
print(json.dumps({"cityId": result["cityId"], "provider": result["provider"], "parameters": result["parameters"], "outputsPromoted": False}, indent=2))
