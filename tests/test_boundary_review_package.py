from hashlib import sha256
import json
from pathlib import Path

import pytest

from core.boundary_promotion import validate_boundary_promotion
from core.boundary_review_package import canonical_json_bytes, prepare_boundary_review_package


KML = b'''<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
<name>Review scope</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90
</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark></Document></kml>'''


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(canonical_json_bytes(payload))


def _ready_repo(tmp_path: Path) -> Path:
    _write_json(tmp_path / "data/cities/bengaluru/metadata/jurisdiction_decision.json", {
        "schemaVersion": 1,
        "cityId": "bengaluru",
        "status": "selected",
        "selectedJurisdiction": {"id": "greater-bengaluru-area", "type": "greater_bengaluru_area"},
    })
    source = tmp_path / "data/cities/bengaluru/sources/boundary.kml"
    source.parent.mkdir(parents=True, exist_ok=True)
    source.write_bytes(KML)
    return source


def test_review_package_is_reproducible_and_pending(tmp_path):
    source = _ready_repo(tmp_path)
    kwargs = dict(
        source_url="https://example.gov/boundary.kml",
        publisher="Example authority", reuse_terms="Public domain",
        retrieved_at="2026-12-08", authority="Example authority",
        dataset_version="Notification 1",
        crosscheck_url="https://example.gov/notification",
        crosschecked_at="2026-12-08", expected_area_km2=1.2,
        area_tolerance_pct=30,
    )
    first = prepare_boundary_review_package(tmp_path, "bengaluru", source, **kwargs)
    second = prepare_boundary_review_package(tmp_path, "bangalore", source, **kwargs)

    assert canonical_json_bytes(first.derived_geojson) == canonical_json_bytes(second.derived_geojson)
    assert first.promotion_record["status"] == "review_required"
    assert {review["decision"] for review in first.promotion_record["reviews"]} == {"pending"}
    assert first.promotion_record["source"]["sha256"] == sha256(KML).hexdigest()

    _write_json(tmp_path / first.derived_path, first.derived_geojson)
    _write_json(tmp_path / first.report_path, first.candidate_report)
    _write_json(tmp_path / first.promotion_path, first.promotion_record)
    gate = validate_boundary_promotion(tmp_path, "bengaluru")
    assert gate["contractValid"] is True
    assert gate["promotionEligible"] is False
    assert gate["reviewCounts"]["pending"] == 3


def test_review_package_requires_ready_jurisdiction(tmp_path):
    source = tmp_path / "data/cities/bengaluru/sources/boundary.kml"
    source.parent.mkdir(parents=True, exist_ok=True)
    source.write_bytes(KML)

    with pytest.raises(ValueError, match="ready jurisdiction"):
        prepare_boundary_review_package(
            tmp_path, "bengaluru", source,
            source_url="https://example.gov/boundary.kml", publisher="Authority",
            reuse_terms="Public domain", retrieved_at="2026-12-08",
            authority="Authority", dataset_version="Version 1",
            crosscheck_url="https://example.gov/notice", crosschecked_at="2026-12-08",
            expected_area_km2=1.2,
        )


def test_review_package_rejects_non_https_provenance(tmp_path):
    source = _ready_repo(tmp_path)
    with pytest.raises(ValueError, match="source_url must be an HTTPS URL"):
        prepare_boundary_review_package(
            tmp_path, "bengaluru", source,
            source_url="http://example.gov/boundary.kml", publisher="Authority",
            reuse_terms="Public domain", retrieved_at="2026-12-08",
            authority="Authority", dataset_version="Version 1",
            crosscheck_url="https://example.gov/notice", crosschecked_at="2026-12-08",
            expected_area_km2=1.2,
        )


def test_review_package_discloses_explicit_topology_repair(tmp_path):
    source = _ready_repo(tmp_path)
    source.write_bytes(KML.replace(
        b"77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90",
        b"77.50,12.90 77.51,12.91 77.51,12.90 77.50,12.91 77.50,12.90",
    ))
    package = prepare_boundary_review_package(
        tmp_path, "bengaluru", source,
        source_url="https://example.gov/boundary.kml", publisher="Authority",
        reuse_terms="Public domain", retrieved_at="2026-12-08",
        authority="Authority", dataset_version="Version 1",
        crosscheck_url="https://example.gov/notice", crosschecked_at="2026-12-08",
        expected_area_km2=0.6, area_tolerance_pct=100, repair_invalid=True,
    )

    assert package.candidate_report["sourceTopologyValid"] is False
    assert package.promotion_record["validation"]["repairApplied"] is True
    assert "shapely.make_valid" in package.promotion_record["transformation"]["method"]
