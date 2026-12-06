from pathlib import Path
import json

from scripts.validate_city_boundary import validate_boundary


ROOT = Path(__file__).parents[1]


def test_new_york_boundary_is_inside_catalog_envelope_and_has_five_boroughs():
    report = validate_boundary(ROOT, "new-york-city", "data/cities/new-york-city/boundary/municipal_boundary.geojson")
    assert report["valid"] is True
    assert report["features"] == 5
    assert report["namedFeatures"] == ["Bronx", "Brooklyn", "Manhattan", "Queens", "Staten Island"]


def test_new_york_thermal_inventory_is_metadata_only_and_has_summer_candidates():
    payload = json.loads((ROOT / "data/cities/new-york-city/thermal/landsat_summer_2024_scene_inventory.json").read_text())
    assert payload["type"] == "FeatureCollection"
    assert payload["numberMatched"] >= 40
    assert any(feature["properties"]["eo:cloud_cover"] < 10 for feature in payload["features"])

