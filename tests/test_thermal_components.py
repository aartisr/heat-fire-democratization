import numpy as np

from scripts.analyze_thermal_components import analyze_components


def test_component_report_is_generic_and_does_not_promote_spectral_outputs(tmp_path):
    path = tmp_path / "thermal.npy"
    np.save(path, np.array([[1.0, np.nan, 2.0], [1.0, np.nan, 2.0]]))
    report = analyze_components(path, connectivity=4)
    assert report["componentCount"] == 2
    assert report["largestComponentFractionOfValidPixels"] == 0.5
    assert report["spectralOutputsPromoted"] is False
