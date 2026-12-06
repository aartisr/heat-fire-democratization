from pathlib import Path

from scripts.validate_componentwise_graph_policy import validate_policy


ROOT = Path(__file__).parents[1]


def test_nyc_componentwise_policy_contract_is_valid():
    report = validate_policy(ROOT, "new-york-city")
    assert report["valid"] is True
    assert report["status"] == "approved"
