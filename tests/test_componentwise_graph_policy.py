import json
from pathlib import Path


ROOT = Path(__file__).parents[1]


def test_nyc_component_policy_is_approved_and_component_safe():
    path = ROOT / "data/cities/new-york-city/metadata/componentwise_graph_policy_draft.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    assert payload["status"] == "approved"
    assert payload["decisionRequired"] is False
    assert payload["outputsPromoted"] is True
    assert "Do not bridge components with virtual edges." in payload["prohibitedShortcuts"]
