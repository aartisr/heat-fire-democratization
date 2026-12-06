#!/usr/bin/env python3
"""Validate the shared city identity catalog and Python runtime projection."""

from __future__ import annotations

import json
from pathlib import Path

from core.cities import list_city_profiles, normalize_city_key

ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    payload = json.loads((ROOT / "data" / "city_catalog.json").read_text(encoding="utf-8"))
    records = payload.get("cities")
    if not isinstance(records, list) or not records:
        raise SystemExit("city catalog must contain a non-empty cities list")
    ids = [record.get("id") for record in records]
    if len(ids) != len(set(ids)) or any(not isinstance(city_id, str) or not city_id for city_id in ids):
        raise SystemExit("city catalog ids must be unique, non-empty strings")
    aliases = [alias for record in records for alias in record.get("aliases", [])]
    if len(aliases) != len({str(alias).lower() for alias in aliases}):
        raise SystemExit("city catalog aliases must be unique")
    python_ids = [profile.key for profile in list_city_profiles()]
    if python_ids != ids:
        raise SystemExit(f"Python catalog projection differs: {python_ids!r} != {ids!r}")
    for record in records:
        for alias in record.get("aliases", []):
            if normalize_city_key(alias) != record["id"]:
                raise SystemExit(f"alias {alias!r} does not normalize to {record['id']!r}")
    print(f"Validated {len(ids)} canonical cities and {len(aliases)} aliases.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
