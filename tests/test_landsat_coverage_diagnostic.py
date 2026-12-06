from pathlib import Path

from scripts.diagnose_landsat_coverage import diagnose


def test_coverage_diagnostic_requires_real_scene_inputs(tmp_path):
    try:
        diagnose(tmp_path / "missing.json", "missing", tmp_path / "boundary.json")
    except FileNotFoundError:
        pass
    else:
        raise AssertionError("Diagnostic must not invent coverage without source inputs")
