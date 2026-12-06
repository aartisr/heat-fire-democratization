#!/usr/bin/env python3
"""Validate a city's disconnected-coverage graph policy draft."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.cities import normalize_city_key


def validate_policy(repo_root: Path, city_id: str) -> dict[str, object]:
    key = normalize_city_key(city_id)
    path = repo_root / "data" / "cities" / key / "metadata" / "componentwise_graph_policy_draft.json"
    errors: list[str] = []
    if not path.exists():
        return {"cityId": key, "valid": False, "errors": [f"Missing componentwise graph policy: {path}"]}
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("cityId") != key:
        errors.append("Policy cityId does not match the requested city.")
    if payload.get("status") not in {"draft_for_technical_and_local_review", "approved"}:
        errors.append("Policy status is not recognized.")
    if payload.get("status") == "approved" and payload.get("decisionRequired"):
        errors.append("An approved policy cannot retain decisionRequired=true.")
    options = payload.get("options", [])
    option_ids = {item.get("id") for item in options if isinstance(item, dict)}
    if payload.get("recommendedSafetyDefault") not in option_ids:
        errors.append("Recommended safety default must identify a declared option.")
    if payload.get("status") == "draft_for_technical_and_local_review" and payload.get("outputsPromoted") is not False:
        errors.append("A draft policy cannot promote outputs before release gates pass.")
    required_phrases = ("bridge", "fill", "citywide")
    prohibited = " ".join(str(item).lower() for item in payload.get("prohibitedShortcuts", []))
    for phrase in required_phrases:
        if phrase not in prohibited:
            errors.append(f"Policy must explicitly address prohibited shortcut: {phrase}.")
    return {"cityId": key, "valid": not errors, "status": payload.get("status"), "errors": errors}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    report = validate_policy(Path(__file__).resolve().parents[1], args.city_id)
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
