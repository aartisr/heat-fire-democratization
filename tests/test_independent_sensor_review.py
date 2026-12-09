from pathlib import Path

import pytest

from core.independent_sensor_review import (
    build_independent_sensor_review,
    record_independent_sensor_review,
    validate_independent_sensor_review,
)


ROOT = Path(__file__).parents[1]


def test_bengaluru_review_dossier_is_valid_pending_and_non_promoting():
    result = validate_independent_sensor_review(ROOT, "bengaluru-india")
    assert result["valid"], result["errors"]
    assert result["status"] == "review_required"
    assert result["reviewComplete"] is False


def test_review_packet_surfaces_time_of_day_disagreement_without_hiding_it():
    dossier = build_independent_sensor_review(ROOT, "bengaluru")
    findings = {item["independentCapturedAt"][:10]: item for item in dossier["automatedFindings"]}
    assert findings["2026-03-27"]["independentDaypart"] == "late_morning"
    assert findings["2026-03-27"]["requiresDisagreementInvestigation"] is False
    assert findings["2026-04-07"]["independentDaypart"] == "late_afternoon"
    assert findings["2026-04-07"]["requiresDisagreementInvestigation"] is True
    assert findings["2026-04-07"]["independentWeatherContext"]["ALLSKY_SFC_SW_DWN"] < 100
    assert findings["2026-04-07"]["referenceWeatherContext"]["ALLSKY_SFC_SW_DWN"] > 900
    assert dossier["promotionEligible"] is False
    assert all(gate["decision"] == "pending" for gate in dossier["reviewGates"])


def test_review_transaction_rejects_unknown_gate_without_mutation():
    with pytest.raises(ValueError, match="review_type"):
        record_independent_sensor_review(
            ROOT, "bengaluru", review_type="automatic_approval",
            decision="approved", reviewer="test", reviewed_at="2026-12-08",
            evidence="Not a real gate.",
        )
