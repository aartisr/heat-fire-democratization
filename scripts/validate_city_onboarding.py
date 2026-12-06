from __future__ import annotations

import argparse
import json
from pathlib import Path

from core.city_onboarding_contract import validate_city_onboarding


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate a city's generic onboarding contract.")
    parser.add_argument("--city-id", required=True, help="Canonical city id or configured alias")
    parser.add_argument("--json", action="store_true", dest="as_json", help="Emit machine-readable JSON")
    args = parser.parse_args()
    report = validate_city_onboarding(Path(__file__).resolve().parents[1], args.city_id)
    if args.as_json:
        print(json.dumps(report, indent=2))
    else:
        print(f"{report['cityName']}: {report['status']}")
        for check in report["checks"]:
            print(f"- {check['id']}: {check['status']} — {check['detail']}")
        for item in report["nextSteps"]:
            print(f"Next: {item}")
    return 0 if report["status"] != "blocked" else 1


if __name__ == "__main__":
    raise SystemExit(main())
