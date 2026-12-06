import json

import numpy as np

from scripts.build_landsat_composite import build_composite


def test_composite_contract_requires_multiple_scenes(tmp_path):
    try:
        build_composite(tmp_path / "missing.json", ["one"], tmp_path / "boundary.json", tmp_path, "test-city")
    except ValueError as exc:
        assert "at least two" in str(exc)
    else:
        raise AssertionError("A single scene must not be accepted as a composite")
