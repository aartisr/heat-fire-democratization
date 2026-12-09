import json

import pytest

from core.boundary_promotion import validate_boundary_promotion
from core.boundary_review_package import canonical_json_bytes, prepare_boundary_review_package_from_receipt
from core.source_acquisition import capture_source, validate_source_receipt


KML = b'''<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Placemark>
<Polygon><outerBoundaryIs><LinearRing><coordinates>
77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90
</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>'''


def _capture(tmp_path, *, archived=False):
    downloaded = tmp_path / "download.kml"
    downloaded.write_bytes(KML)
    return capture_source(
        tmp_path, "bangalore", downloaded,
        source_id="gba-boundary-september-2025", source_role="boundary_candidate",
        source_url="https://example.gov/gba-boundary.kml", publisher="Example authority",
        retrieved_at="2026-12-08", reuse_terms="Public domain",
        reuse_evidence_url="https://example.gov/terms",
        acquisition_method="Interactive publisher download",
        archive_replay_url="https://web.archive.org/web/20260120004726id_/https://example.gov/gba-boundary.kml" if archived else None,
        archive_timestamp="20260120004726" if archived else None,
        archive_cdx_digest="IECI4AEV2D7DQMVR5YM3LGTVRX6MLEJ4" if archived else None,
    )


def test_capture_creates_immutable_valid_receipt(tmp_path):
    artifact, receipt, payload = _capture(tmp_path)

    assert artifact.read_bytes() == KML
    assert payload["promotionStatus"] == "quarantined"
    assert validate_source_receipt(tmp_path, receipt)["valid"] is True


def test_capture_preserves_structured_archive_provenance(tmp_path):
    _, receipt, payload = _capture(tmp_path, archived=True)

    assert payload["archiveTimestamp"] == "20260120004726"
    assert payload["archiveCdxDigest"] == "IECI4AEV2D7DQMVR5YM3LGTVRX6MLEJ4"
    assert validate_source_receipt(tmp_path, receipt)["valid"] is True


def test_archive_provenance_must_be_complete(tmp_path):
    downloaded = tmp_path / "download.kml"
    downloaded.write_bytes(KML)
    with pytest.raises(ValueError, match="must be supplied together"):
        capture_source(
            tmp_path, "bengaluru", downloaded,
            source_id="gba-boundary-september-2025", source_role="boundary_candidate",
            source_url="https://example.gov/gba-boundary.kml", publisher="Example authority",
            retrieved_at="2026-12-08", reuse_terms="Public domain",
            reuse_evidence_url="https://example.gov/terms",
            acquisition_method="Archive replay",
            archive_timestamp="20260120004726",
        )


def test_capture_refuses_overwrite(tmp_path):
    _capture(tmp_path)
    with pytest.raises(FileExistsError, match="Refusing to overwrite"):
        _capture(tmp_path)


def test_receipt_detects_source_tampering(tmp_path):
    artifact, receipt, _ = _capture(tmp_path)
    artifact.write_bytes(KML + b"changed")

    result = validate_source_receipt(tmp_path, receipt)

    assert result["valid"] is False
    assert any("sha256" in error or "bytes" in error for error in result["errors"])


def test_receipt_drives_pending_boundary_review_package(tmp_path):
    _, receipt, _ = _capture(tmp_path)
    decision = tmp_path / "data/cities/bengaluru/metadata/jurisdiction_decision.json"
    decision.parent.mkdir(parents=True, exist_ok=True)
    decision.write_text(json.dumps({
        "schemaVersion": 1, "cityId": "bengaluru", "status": "selected",
        "selectedJurisdiction": {"id": "greater-bengaluru-area", "type": "greater_bengaluru_area"},
    }), encoding="utf-8")

    package = prepare_boundary_review_package_from_receipt(
        tmp_path, "bengaluru", receipt,
        authority="Example authority", dataset_version="Notification 1",
        crosscheck_url="https://example.gov/notification", crosschecked_at="2026-12-08",
        expected_area_km2=1.2, area_tolerance_pct=30,
    )

    assert package.promotion_record["status"] == "review_required"
    assert package.promotion_record["source"]["sha256"] == json.loads(receipt.read_text())["sha256"]
    assert package.promotion_record["source"]["sourceReceipt"].endswith("gba-boundary-september-2025.json")
    for relative, payload in (
        (package.derived_path, package.derived_geojson),
        (package.report_path, package.candidate_report),
        (package.promotion_path, package.promotion_record),
    ):
        output = tmp_path / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        output.write_bytes(canonical_json_bytes(payload))
    gate = validate_boundary_promotion(tmp_path, "bengaluru")
    assert gate["contractValid"] is True
    assert gate["promotionEligible"] is False
