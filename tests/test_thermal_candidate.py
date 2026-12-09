from pathlib import Path

from core.thermal_candidate import validate_thermal_candidate


ROOT = Path(__file__).parents[1]
METADATA = ROOT / "data/cities/bengaluru/thermal/candidates/landsat-2026-04-01/lc08_l2sp_144051_20260401_02_t1_metadata.json"


def test_bengaluru_candidate_is_checksum_bound_and_non_promoted():
    report = validate_thermal_candidate(ROOT, "bengaluru", METADATA)
    assert report["valid"] is True
    assert report["sceneId"] == "LC08_L2SP_144051_20260401_02_T1"
    assert report["coverageFractionWithinBoundary"] > 0.99


def test_candidate_cannot_be_reused_for_another_city():
    report = validate_thermal_candidate(ROOT, "chicago", METADATA)
    assert report["valid"] is False
