from pathlib import Path


ROOT = Path(__file__).parents[1]


def test_union_contract_preserves_source_codes_and_promotion_gate():
    source = (ROOT / "scripts/build_observed_thermal_union.py").read_text(encoding="utf-8")
    assert '"sourceCodes"' in source
    assert '"outputsPromoted": False' in source
    assert "overlapDifferenceMeanC" in source
