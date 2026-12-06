import json
from pathlib import Path

from core.city_maps import city_map_payload


ROOT = Path(__file__).parents[1]


def test_each_registered_thermal_source_declares_exact_wgs84_grid_bounds():
    metadata = json.loads((ROOT / "data/metadata/thermal_sources.json").read_text(encoding="utf-8"))
    assert metadata
    for source_id, source in metadata.items():
        bounds = source.get("bounds_wgs84")
        assert isinstance(bounds, list), source_id
        assert len(bounds) == 4, source_id
        assert all(isinstance(value, (int, float)) for value in bounds), source_id
        assert bounds[0] < bounds[2] and bounds[1] < bounds[3], source_id


def test_thermal_grid_bounds_are_not_the_broad_city_validation_envelope():
    metadata = json.loads((ROOT / "data/metadata/thermal_sources.json").read_text(encoding="utf-8"))
    city_bounds = [-71.25, 42.15, -70.8, 42.45]
    for source in metadata.values():
        assert source["bounds_wgs84"] != city_bounds


def test_python_map_uses_source_bounds_for_thermal_cells():
    metadata = json.loads((ROOT / "data/cities/boston/metadata/thermal_sources.json").read_text(encoding="utf-8"))
    payload = city_map_payload("boston")
    assert payload["thermalSources"]
    for source in payload["thermalSources"]:
        assert source["gridBoundsWgs84"] == metadata[source["id"]]["bounds_wgs84"]
