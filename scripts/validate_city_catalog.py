#!/usr/bin/env python3
"""Validate the shared city identity catalog and Python runtime projection."""

from __future__ import annotations

import json
from pathlib import Path

from core.cities import list_city_profiles, normalize_city_key
from core.city_jurisdiction import jurisdiction_contract
from core.city_source_research import validate_source_research
from core.boundary_promotion import validate_boundary_promotion
from core.thermal_acquisition_plan import validate_thermal_acquisition_plan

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
        jurisdiction = jurisdiction_contract(ROOT, str(record["id"]))
        if jurisdiction is not None and jurisdiction["status"] == "blocked":
            raise SystemExit(f"invalid jurisdiction contract for {record['id']}: {jurisdiction['detail']}")
        source_research = validate_source_research(ROOT, str(record["id"]))
        if source_research["status"] == "blocked":
            raise SystemExit(f"invalid source-research ledger for {record['id']}: {source_research['errors']}")
        boundary_promotion = validate_boundary_promotion(ROOT, str(record["id"]))
        if not boundary_promotion["contractValid"]:
            raise SystemExit(f"invalid boundary-promotion record for {record['id']}: {boundary_promotion['errors']}")
        thermal_plan = validate_thermal_acquisition_plan(ROOT, str(record["id"]))
        if not thermal_plan["contractValid"]:
            raise SystemExit(f"invalid thermal-acquisition plan for {record['id']}: {thermal_plan['errors']}")
    print(f"Validated {len(ids)} canonical cities and {len(aliases)} aliases.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
