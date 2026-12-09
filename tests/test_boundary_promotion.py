from hashlib import sha256
import json
from pathlib import Path

from core.boundary_candidate import inspect_boundary_candidate
from core.boundary_promotion import validate_boundary_promotion
from core.source_acquisition import capture_source


ROOT = Path(__file__).parents[1]
KML = b'''<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
<name>Test jurisdiction</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90
</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark></Document></kml>'''


def _write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


def _approved_repo(tmp_path: Path) -> tuple[Path, dict[str, object]]:
    city_root = tmp_path / "data/cities/bengaluru"
    source_path = city_root / "sources/boundary.kml"
    source_path.parent.mkdir(parents=True)
    source_path.write_bytes(KML)
    report, geojson = inspect_boundary_candidate(ROOT, "bengaluru", source_path)
    derived_path = city_root / "boundary/candidate.geojson"
    _write_json(derived_path, geojson)
    report_path = city_root / "metadata/boundary_candidate_report.json"
    _write_json(report_path, report)
    _write_json(city_root / "metadata/jurisdiction_decision.json", {
        "schemaVersion": 1,
        "cityId": "bengaluru",
        "status": "selected",
        "selectedJurisdiction": {"id": "greater-bengaluru-area", "type": "greater_bengaluru_area"},
    })
    payload: dict[str, object] = {
        "schemaVersion": 1,
        "cityId": "bengaluru",
        "status": "approved",
        "source": {
            "sourceUrl": "https://example.gov/boundary.kml",
            "publisher": "Example government authority",
            "licenseOrReuseTerms": "Public domain",
            "retrievedAt": "2026-12-08",
            "artifact": "data/cities/bengaluru/sources/boundary.kml",
            "sha256": sha256(KML).hexdigest(),
        },
        "jurisdiction": {
            "id": "greater-bengaluru-area",
            "type": "greater_bengaluru_area",
            "authority": "Example government authority",
            "notificationOrDatasetVersion": "Notification 1",
            "authoritativeCrosscheckUrl": "https://example.gov/notification",
            "crosscheckResult": "matched",
            "crosscheckedAt": "2026-12-08",
        },
        "transformation": {
            "sourceCrs": "EPSG:4326",
            "targetCrs": "EPSG:4326",
            "method": "KML polygon coordinates converted without simplification",
            "derivedArtifact": "data/cities/bengaluru/boundary/candidate.geojson",
            "derivedSha256": sha256(derived_path.read_bytes()).hexdigest(),
        },
        "validation": {
            "candidateReport": "data/cities/bengaluru/metadata/boundary_candidate_report.json",
            "areaCheck": "passed",
            "topologyCheck": "passed",
            "boundsCheck": "passed",
        },
        "reviews": [
            {"type": review_type, "decision": "approved", "reviewer": "reviewer", "reviewedAt": "2026-12-08", "evidence": "Recorded review evidence"}
            for review_type in ("jurisdiction_scope", "reuse_terms", "geometry_qa")
        ],
    }
    _write_json(city_root / "metadata/boundary_promotion.json", payload)
    return tmp_path, payload


def test_missing_record_is_valid_but_not_eligible(tmp_path):
    report = validate_boundary_promotion(tmp_path, "bengaluru")

    assert report["contractValid"] is True
    assert report["status"] == "not_started"
    assert report["promotionEligible"] is False


def test_bengaluru_approved_record_is_valid_and_eligible():
    report = validate_boundary_promotion(ROOT, "bengaluru")

    assert report["contractValid"] is True
    assert report["status"] == "approved"
    assert report["promotionEligible"] is True


def test_repaired_candidate_cannot_hide_source_topology_or_repair(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    report_path = repo / "data/cities/bengaluru/metadata/boundary_candidate_report.json"
    candidate_report = json.loads(report_path.read_text(encoding="utf-8"))
    candidate_report.update({
        "repairApplied": True,
        "sourceTopologyValid": False,
        "repairs": [{"method": "shapely.make_valid", "sourceIssue": "Self-intersection"}],
    })
    _write_json(report_path, candidate_report)
    payload["validation"].update({
        "repairApplied": False,
        "sourceTopologyValid": True,
        "repairDetails": [],
    })
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    result = validate_boundary_promotion(repo, "bengaluru")

    assert result["contractValid"] is False
    assert any("repairApplied" in error for error in result["errors"])
    assert any("sourceTopologyValid" in error for error in result["errors"])


def test_complete_approved_record_is_eligible(tmp_path):
    repo, _ = _approved_repo(tmp_path)

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is True
    assert report["promotionEligible"] is True
    assert report["checkedArtifacts"] == 3


def test_reuse_evidence_receipt_is_checksum_bound(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    downloaded = repo / "reuse-page.html"
    downloaded.write_text("<p>Public domain</p>", encoding="utf-8")
    artifact, receipt, _ = capture_source(
        repo, "bengaluru", downloaded,
        source_id="boundary-reuse-evidence", source_role="reuse_terms_evidence",
        source_url="https://example.gov/boundary-license", publisher="Example authority",
        retrieved_at="2026-12-08", reuse_terms="Public domain",
        reuse_evidence_url="https://example.gov/boundary-license",
        acquisition_method="Archived publisher page",
    )
    payload["source"].update({
        "reuseEvidenceUrl": "https://example.gov/boundary-license",
        "reuseEvidenceReceipt": receipt.relative_to(repo).as_posix(),
    })
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    assert validate_boundary_promotion(repo, "bengaluru")["contractValid"] is True
    artifact.write_text("changed", encoding="utf-8")
    result = validate_boundary_promotion(repo, "bengaluru")

    assert result["contractValid"] is False
    assert any("Source receipt is invalid" in error for error in result["errors"])


def test_review_required_is_valid_with_explicit_pending_reviews(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    payload["status"] = "review_required"
    payload["reviews"] = [
        {"type": review["type"], "decision": "pending", "reviewer": review["reviewer"]}
        for review in payload["reviews"]
    ]
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is True
    assert report["promotionEligible"] is False
    assert report["reviewCounts"]["pending"] == 3


def test_approved_status_rejects_pending_review(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    payload["reviews"][0] = {
        "type": "jurisdiction_scope", "decision": "pending", "reviewer": "reviewer",
    }
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is False
    assert report["promotionEligible"] is False
    assert any("cannot contain pending" in error for error in report["errors"])


def test_hash_tampering_blocks_promotion(tmp_path):
    repo, _ = _approved_repo(tmp_path)
    source = repo / "data/cities/bengaluru/sources/boundary.kml"
    source.write_bytes(KML + b"\n<!-- changed -->")

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is False
    assert report["promotionEligible"] is False
    assert any("does not match" in error for error in report["errors"])


def test_missing_review_blocks_promotion(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    payload["reviews"] = payload["reviews"][:-1]
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is False
    assert report["promotionEligible"] is False
    assert any("Missing required review types" in error for error in report["errors"])


def test_jurisdiction_mismatch_blocks_promotion(tmp_path):
    repo, payload = _approved_repo(tmp_path)
    payload["jurisdiction"]["id"] = "bengaluru-east"
    payload["jurisdiction"]["type"] = "city_corporation"
    _write_json(repo / "data/cities/bengaluru/metadata/boundary_promotion.json", payload)

    report = validate_boundary_promotion(repo, "bengaluru")

    assert report["contractValid"] is False
    assert any("exactly match" in error for error in report["errors"])
