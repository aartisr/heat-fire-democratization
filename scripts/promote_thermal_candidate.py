#!/usr/bin/env python3
import argparse
import json
from pathlib import Path

from core.thermal_promotion import promote_thermal_candidate


def main() -> None:
    parser = argparse.ArgumentParser(description="Atomically promote one approved thermal candidate.")
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--promoted-by", required=True)
    parser.add_argument("--promoted-at", required=True)
    args = parser.parse_args()
    print(json.dumps(promote_thermal_candidate(Path.cwd(), args.city_id, promoted_by=args.promoted_by, promoted_at=args.promoted_at), indent=2))


if __name__ == "__main__":
    main()
