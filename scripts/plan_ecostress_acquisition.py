#!/usr/bin/env python3
"""Create a non-promoted ECOSTRESS download plan from registered metadata."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from core.ecostress_selection import select_ecostress_overpasses
from core.thermal_inventory import load_provider_granules, resolve_provider_inventory


def build_plan(repo_root: Path, city_id: str, output: Path, max_overpasses: int) -> dict[str, object]:
    inventory = resolve_provider_inventory(repo_root, city_id, "ecostress_l2t_lste_v002")
    if inventory is None:
        raise ValueError(f"No registered ECOSTRESS inventory is available for {city_id}")
    thermal_manifest = repo_root / "data" / "cities" / city_id / "metadata" / "thermal_sources.json"
    sources = json.loads(thermal_manifest.read_text(encoding="utf-8"))
    reference = next(
        (source.get("captured_at") for source in sources.values() if isinstance(source, dict) and source.get("enabled", True)),
        None,
    )
    if not isinstance(reference, str):
        raise ValueError(f"No enabled reference thermal observation is registered for {city_id}")

    selected = select_ecostress_overpasses(load_provider_granules(inventory), reference, max_overpasses=max_overpasses)
    granule_ids = [granule_id for group in selected for granule_id in group["granuleIds"]]
    plan = {
        "schemaVersion": 1,
        "cityId": city_id,
        "providerAdapter": "ecostress_l2t_lste_v002",
        "inventoryPath": str(inventory.relative_to(repo_root)),
        "inventorySha256": hashlib.sha256(inventory.read_bytes()).hexdigest(),
        "referenceObservedAt": reference,
        "selectionMethod": "paired adjacent tiles first, then minimum absolute time from the registered reference observation",
        "selectedOverpasses": selected,
        "selectedGranuleIds": granule_ids,
        "status": "ready_for_authenticated_download",
        "outputsPromoted": False,
        "limitations": [
            "Metadata proximity does not establish cloud-free or boundary-complete coverage.",
            "Every downloaded tile must pass QC, boundary masking, provenance, and independent-sensor comparison before promotion.",
            "Earthdata credentials and session cookies are runtime-only and are never written to this plan.",
        ],
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(plan, indent=2) + "\n", encoding="utf-8")
    return plan


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--max-overpasses", type=int, default=2)
    args = parser.parse_args()
    plan = build_plan(Path(__file__).resolve().parents[1], args.city_id, args.output, args.max_overpasses)
    print(json.dumps({key: plan[key] for key in ("cityId", "status", "referenceObservedAt", "selectedGranuleIds", "outputsPromoted")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
