from pathlib import Path

from scripts.validate_city_graph_spec import validate_graph_spec


ROOT = Path(__file__).parents[1]


def test_new_york_graph_spec_is_approved_and_references_real_inputs():
    report = validate_graph_spec(ROOT, "new-york-city")
    assert report["valid"] is True
    assert report["status"] == "approved"
    assert "A single citywide spectral gap is intentionally not computed because the approved method is component-wise." in report["notYetComputed"]
