#!/usr/bin/env python3
"""Write reviewed, non-executing thermal provider requests for one city."""

from __future__ import annotations

import argparse
from pathlib import Path

from core.cities import normalize_city_key
from core.thermal_inventory_requests import inventory_request_bytes


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    output = Path(args.output).resolve()
    city_root = (root / "data" / "cities" / normalize_city_key(args.city_id)).resolve()
    if city_root not in output.parents:
        raise ValueError("Inventory request output must remain inside the selected city directory.")
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite inventory requests: {output}")
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(inventory_request_bytes(root, args.city_id))
    print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
