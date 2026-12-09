#!/usr/bin/env python3
import argparse
import json
from pathlib import Path

from core.thermal_promotion import validate_thermal_promotion


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate a city's thermal promotion chain.")
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()
    result = validate_thermal_promotion(Path.cwd(), args.city_id)
    print(json.dumps(result, indent=2))
    raise SystemExit(0 if result["promotionEligible"] else 1)


if __name__ == "__main__":
    main()
