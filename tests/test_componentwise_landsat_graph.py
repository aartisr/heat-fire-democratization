import numpy as np

from scripts.run_componentwise_landsat_graph import _spectral_metrics, run


def test_tiny_reduced_component_is_skipped_without_crashing():
    assert _spectral_metrics(np.ones((1, 4), dtype="float32")) is None
    assert _spectral_metrics(np.ones((4, 1), dtype="float32")) is None


def test_componentwise_graph_pilot_never_promotes_outputs(tmp_path):
    path = tmp_path / "thermal.npy"
    values = np.full((8, 8), np.nan, dtype="float32")
    values[:4, :4] = np.arange(16, dtype="float32").reshape(4, 4)
    values[5:, 5:] = 10
    np.save(path, values)
    report = run(path, minimum_pixels=2, max_components=2, max_size=20)
    assert report["status"] == "diagnostic_not_promoted"
    assert report["outputsPromoted"] is False
    assert report["cityId"] == "unspecified"
    assert len(report["components"]) == 2


def test_componentwise_graph_pilot_accepts_city_id(tmp_path):
    path = tmp_path / "thermal.npy"
    values = np.ones((4, 4), dtype="float32")
    np.save(path, values)
    report = run(path, minimum_pixels=2, max_components=2, max_size=20, city_id="boston")
    assert report["cityId"] == "boston"
