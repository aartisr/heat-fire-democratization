from pathlib import Path

from core.scoped_spectral_preflight import (
    build_scoped_spectral_preflight,
    validate_scoped_spectral_preflight,
)


ROOT = Path(__file__).parents[1]
METADATA = Path("data/cities/bengaluru/overlays/landsat_2026_componentwise_candidate/overlay_candidate_metadata.json")
SENSITIVITY = Path("data/cities/bengaluru/metadata/componentwise_graph_sensitivity.json")
PERSISTENCE = Path("data/cities/bengaluru/metadata/componentwise_partition_persistence.json")
REPORT = Path("data/cities/bengaluru/metadata/scoped_spectral_preflight.json")


def test_bengaluru_preflight_passes_machine_checks_but_fails_closed_on_reviews():
    report = build_scoped_spectral_preflight(
        ROOT, "bengaluru-india",
        candidate_metadata=METADATA,
        sensitivity_report=SENSITIVITY,
        persistence_report=PERSISTENCE,
    )
    assert report["status"] == "blocked_preconditions"
    assert all(report["machineChecks"].values())
    assert [item["id"] for item in report["blockers"]] == [
        "independent_sensor_review",
        "scale_sensitivity_interpretation",
        "scoped_spectral_release_review",
    ]
    assert report["outputsPromoted"] is False
    assert report["releaseEligible"] is False


def test_checked_in_preflight_is_checksum_current():
    result = validate_scoped_spectral_preflight(ROOT, "bangalore", REPORT)
    assert result["valid"], result["errors"]
