from pathlib import Path

from core.thermal_inventory import load_provider_granules, resolve_provider_inventory


ROOT = Path(__file__).resolve().parents[1]


def test_bengaluru_ecostress_inventory_resolves_through_city_catalog() -> None:
    inventory = resolve_provider_inventory(ROOT, "bengaluru", "ecostress_l2t_lste_v002")

    assert inventory is not None
    assert inventory.as_posix().endswith("thermal/provider_responses/ecostress-l2t-lste-v002.json")
    assert len(load_provider_granules(inventory)) == 43


def test_provider_inventory_resolver_is_city_scoped() -> None:
    inventory = resolve_provider_inventory(ROOT, "bengaluru-india", "ecostress_l2t_lste_v002")

    assert inventory is not None
    assert "/bengaluru/" in inventory.as_posix()
