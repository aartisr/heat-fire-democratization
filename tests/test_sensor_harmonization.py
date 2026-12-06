from pathlib import Path


ROOT = Path(__file__).parents[1]


def test_harmonization_analysis_keeps_adjustments_as_scenarios():
    source = (ROOT / "scripts/analyze_sensor_harmonization.py").read_text(encoding="utf-8")
    assert "mean_align_ecostress_to_landsat" in source
    assert "median_align_ecostress_to_landsat" in source
    assert '"outputsPromoted": False' in source
