import json

from scripts.assess_componentwise_graph_readiness import assess


def test_componentwise_assessment_keeps_policy_unapproved(tmp_path):
    source = tmp_path / "components.json"
    source.write_text(json.dumps({
        "connectivity": 8,
        "validPixelCount": 12,
        "components": [
            {"pixelCount": 10},
            {"pixelCount": 2},
        ],
    }))
    report = assess(source)
    assert report["componentWiseGraphEligibility"]["2"]["eligibleComponentCount"] == 2
    assert report["policyStatus"] == "not_approved"
    assert report["spectralOutputsPromoted"] is False
