#!/usr/bin/env python3
"""Validate the interactive city activation SLA without running release gates."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.city_onboarding_contract import validate_city_onboarding


parser = argparse.ArgumentParser(description="Validate a city's under-30-minute interactive activation path.")
parser.add_argument("--city-id", required=True)
args = parser.parse_args()
report = validate_city_onboarding(Path(__file__).resolve().parents[1], args.city_id)
result = {
    "cityId": report["cityId"],
    "cityName": report["cityName"],
    "activationSla": report["activationSla"],
    "releaseStage": report["releaseStage"],
    "releaseReady": report["ready"],
}
print(json.dumps(result, indent=2))
raise SystemExit(0 if result["activationSla"]["achieved"] else 2)
