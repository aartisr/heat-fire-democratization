from pathlib import Path


ROOT = Path(__file__).parents[1]


def test_ecostress_processor_has_explicit_quality_and_promotion_gates():
    source = (ROOT / "scripts/process_ecostress_candidate.py").read_text(encoding="utf-8")
    assert "(qc & 0b11) == 0" in source
    assert "cloud == 0" in source
    assert "water == 0" in source
    assert '"outputsPromoted": False' in source
    assert "studyAreaPixelCount" in source
    assert "validate_download_manifest" in source
    assert "exactly one selected overpass" in source
