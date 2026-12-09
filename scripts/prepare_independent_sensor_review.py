#!/usr/bin/env python3
"""Prepare a pending, non-promoted independent-sensor review dossier."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.independent_sensor_review import build_independent_sensor_review


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--replace-pending", action="store_true")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    payload = build_independent_sensor_review(root, args.city_id)
    output = root / "data" / "cities" / payload["cityId"] / "metadata" / "independent_sensor_review.json"
    if output.exists():
        existing = json.loads(output.read_text(encoding="utf-8"))
        all_pending = all(gate.get("decision") == "pending" for gate in existing.get("reviewGates", []))
        if not args.replace_pending or existing.get("status") != "review_required" or not all_pending:
            raise SystemExit(f"Review dossier already contains decisions or replacement was not authorized: {output}")
    output.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": payload["cityId"], "status": payload["status"], "reviewGates": len(payload["reviewGates"]), "promotionEligible": False}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
