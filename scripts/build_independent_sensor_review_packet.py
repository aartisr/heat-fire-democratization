#!/usr/bin/env python3
from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.independent_sensor_review_packet import write_review_packet


parser = argparse.ArgumentParser(description="Build a non-decisional independent-sensor reviewer packet.")
parser.add_argument("--city-id", required=True)
args = parser.parse_args()
packet = write_review_packet(Path(__file__).resolve().parents[1], args.city_id)
print(json.dumps({
    "cityId": packet["cityId"],
    "status": packet["status"],
    "dossierStatus": packet["dossierStatus"],
    "reviewGateCount": len(packet["reviewGates"]),
    "outputsPromoted": False,
}, indent=2))
