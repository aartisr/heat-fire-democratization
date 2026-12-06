from pathlib import Path

from scripts.validate_city_provenance import validate_provenance


ROOT = Path(__file__).parents[1]


def test_new_york_source_manifest_hashes_and_paths_are_valid():
    report = validate_provenance(ROOT, "new-york-city")
    assert report["valid"] is True
    # The manifest is intentionally extensible: adding a validated artifact
    # must not require rewriting a brittle test expectation.
    assert report["checked"] >= 1
    assert report["errors"] == []
