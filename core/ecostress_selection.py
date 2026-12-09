"""Deterministic, metadata-only ECOSTRESS acquisition planning."""

from __future__ import annotations

from datetime import datetime
from typing import Any


def _timestamp(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _tile_id(granule_id: str) -> str:
    parts = granule_id.split("_")
    return parts[5] if len(parts) > 5 else "unknown"


def select_ecostress_overpasses(
    granules: list[dict[str, Any]],
    reference_captured_at: str,
    *,
    max_overpasses: int = 2,
) -> list[dict[str, Any]]:
    """Prefer spatially paired overpasses nearest a reference observation."""
    reference = _timestamp(reference_captured_at)
    groups: dict[str, list[dict[str, Any]]] = {}
    for granule in granules:
        captured_at = granule.get("time_start")
        granule_id = granule.get("producer_granule_id")
        if isinstance(captured_at, str) and isinstance(granule_id, str):
            groups.setdefault(captured_at, []).append(granule)

    ranked: list[tuple[int, float, str, list[dict[str, Any]]]] = []
    for captured_at, entries in groups.items():
        tile_count = len({_tile_id(str(entry["producer_granule_id"])) for entry in entries})
        delta_hours = abs((_timestamp(captured_at) - reference).total_seconds()) / 3600
        # A paired overpass is safer than a slightly closer single tile because
        # Bengaluru spans adjacent ECOSTRESS tiles. Processing still determines
        # actual boundary coverage; this rank never asserts it in advance.
        ranked.append((0 if tile_count >= 2 else 1, delta_hours, captured_at, entries))
    ranked.sort(key=lambda item: (item[0], item[1], item[2]))

    selected = []
    for _coverage_rank, delta_hours, captured_at, entries in ranked[:max_overpasses]:
        selected.append({
            "capturedAt": captured_at,
            "differenceFromReferenceHours": round(delta_hours, 3),
            "tileIds": sorted({_tile_id(str(entry["producer_granule_id"])) for entry in entries}),
            "granuleIds": sorted(str(entry["producer_granule_id"]) for entry in entries),
            "coverageStatus": "candidate_pair_requires_boundary_qa" if len(entries) >= 2 else "partial_candidate_requires_boundary_qa",
        })
    return selected
