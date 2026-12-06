from pathlib import Path

from scripts.validate_city_thermal import validate_thermal


ROOT = Path(__file__).parents[1]


def test_new_york_registered_landsat_thermal_package_is_valid():
    report = validate_thermal(ROOT, "new-york-city")
    assert report["valid"] is True
    assert report["sources"] == 2
    assert {item["truthStatus"] for item in report["sourceReports"]} == {"observed", "observed_derived_composite"}
