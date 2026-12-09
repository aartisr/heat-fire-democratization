from pathlib import Path

import pytest

from core.thermal_processing_inputs import validate_qa_bound_processing_inputs


ROOT = Path(__file__).parents[1]
CITY = ROOT / "data/cities/bengaluru"
QA_HASH = "6ef3031235ab05a24d0d979ba9eead379c75d54038a0a91332fe9c58292243c6"


def test_processing_inputs_are_exactly_qa_bound():
    result = validate_qa_bound_processing_inputs(
        ROOT,
        "bangalore",
        inventory_path=CITY / "thermal/qa/planetary_computer_landsat_inventory.json",
        boundary_path=CITY / "boundary/municipal_boundary.geojson",
        expected_qa_sha256=QA_HASH,
    )
    assert result["cityId"] == "bengaluru"


def test_processing_inputs_reject_an_unreviewed_inventory(tmp_path):
    inventory = tmp_path / "inventory.json"
    inventory.write_text("{}")
    with pytest.raises(ValueError, match="do not match"):
        validate_qa_bound_processing_inputs(
            ROOT,
            "bengaluru",
            inventory_path=inventory,
            boundary_path=CITY / "boundary/municipal_boundary.geojson",
            expected_qa_sha256=QA_HASH,
        )
