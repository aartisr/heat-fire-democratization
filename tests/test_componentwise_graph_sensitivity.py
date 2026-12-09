from pathlib import Path

from scripts.compare_componentwise_graph_sensitivity import compare


ROOT = Path(__file__).parents[1]


def test_bengaluru_sensitivity_remains_non_promoted_and_fail_closed():
    paths = [
        ROOT / "data/cities/bengaluru/metadata/componentwise_sensitivity_size80.json",
        ROOT / "data/cities/bengaluru/metadata/componentwise_graph_pilot.json",
        ROOT / "data/cities/bengaluru/metadata/componentwise_sensitivity_size160.json",
    ]
    result = compare(paths)
    assert result["cityId"] == "bengaluru"
    assert result["status"] == "scale_sensitive_review_required"
    assert result["partitionPersistenceAssessed"] is False
    assert result["outputsPromoted"] is False
