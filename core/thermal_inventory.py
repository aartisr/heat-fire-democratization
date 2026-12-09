"""Resolve provider inventories through the city thermal catalog contract."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from .cities import normalize_city_key


def resolve_provider_inventory(
    repo_root: Path,
    city_id: str,
    provider_adapter: str,
) -> Path | None:
    """Return the registered provider response without assuming a city filename."""
    city_key = normalize_city_key(city_id)
    thermal_root = repo_root / "data" / "cities" / city_key / "thermal"
    catalog_path = thermal_root / "scene_inventory.json"
    if catalog_path.exists():
        try:
            catalog = json.loads(catalog_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            catalog = {}
        providers = catalog.get("providers", []) if isinstance(catalog, dict) else []
        for provider in providers:
            if not isinstance(provider, dict) or provider.get("adapter") != provider_adapter:
                continue
            response = provider.get("response")
            if isinstance(response, str):
                candidate = repo_root / response
                if candidate.exists():
                    return candidate

    canonical = thermal_root / "provider_responses" / f"{provider_adapter.replace('_', '-')}.json"
    if canonical.exists():
        return canonical

    # Compatibility only: old packages predated scene_inventory.json.
    legacy = thermal_root / "ecostress_summer_2024_granule_inventory.json"
    return legacy if provider_adapter.startswith("ecostress") and legacy.exists() else None


def load_provider_granules(inventory: Path) -> list[dict[str, Any]]:
    """Normalize supported provider-response shapes to one immutable list."""
    payload = json.loads(inventory.read_text(encoding="utf-8"))
    if isinstance(payload, dict) and isinstance(payload.get("granules"), list):
        return [item for item in payload["granules"] if isinstance(item, dict)]
    feed = payload.get("feed") if isinstance(payload, dict) else None
    entries = feed.get("entry") if isinstance(feed, dict) else None
    if isinstance(entries, list):
        return [item for item in entries if isinstance(item, dict)]
    raise ValueError(f"Unsupported provider inventory schema: {inventory}")
