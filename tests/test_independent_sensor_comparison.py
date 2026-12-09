from pathlib import Path

from core.independent_sensor_comparison import validate_independent_sensor_comparison


ROOT = Path(__file__).parents[1]


def test_bengaluru_independent_sensor_report_is_hash_bound_and_non_promoted():
    result = validate_independent_sensor_comparison(ROOT, "bangalore")
    assert result["valid"], result["errors"]
    assert result["reviewEligible"] is True
    assert result["status"] == "independent_sensor_review_required"
    assert result["comparisonCount"] == 4
