from pathlib import Path

import json

from core.boundary_crosscheck import build_boundary_crosscheck, validate_boundary_crosscheck
from core.boundary_review_package import canonical_json_bytes
from core.source_acquisition import capture_source


def _kml(name: str, coordinates: str) -> bytes:
    return f'''<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2">
    <Placemark><name>{name}</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
    {coordinates}
    </coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></kml>'''.encode()


def _capture(root: Path, source_id: str, raw: bytes):
    downloaded = root / f"{source_id}.kml"
    downloaded.write_bytes(raw)
    _, receipt, _ = capture_source(
        root, "bengaluru", downloaded, source_id=source_id,
        source_role="boundary_crosscheck", source_url=f"https://example.gov/{source_id}.kml",
        publisher="Example authority", retrieved_at="2026-12-08",
        reuse_terms="Public domain", reuse_evidence_url="https://example.gov/terms",
        acquisition_method="Test fixture",
    )
    return receipt


def test_crosscheck_reports_exact_spatial_agreement_without_approval(tmp_path):
    square = "77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90"
    candidate = _capture(tmp_path, "candidate-boundary", _kml("candidate", square))
    reference = _capture(tmp_path, "reference-boundary", _kml("reference", square))

    report = build_boundary_crosscheck(
        tmp_path, "bengaluru", candidate, reference, compared_at="2026-12-08",
    )

    assert report["promotionAllowed"] is False
    assert report["reviewDecision"] == "pending"
    assert report["metrics"]["intersectionOverUnion"] == 1.0
    assert report["metrics"]["symmetricDifferenceAreaKm2"] == 0.0
    assert report["metrics"]["outerBoundaryHausdorffDistanceMeters"] == 0.0
    assert report["metrics"]["referenceInteriorRingCount"] == 0


def test_crosscheck_quantifies_nonmatching_geometry(tmp_path):
    candidate = _capture(
        tmp_path, "candidate-boundary",
        _kml("candidate", "77.50,12.90 77.52,12.90 77.52,12.92 77.50,12.92 77.50,12.90"),
    )
    reference = _capture(
        tmp_path, "reference-boundary",
        _kml("reference", "77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90"),
    )

    report = build_boundary_crosscheck(
        tmp_path, "bengaluru", candidate, reference, compared_at="2026-12-08",
    )

    assert report["metrics"]["intersectionOverUnion"] < 0.26
    assert report["metrics"]["candidateOnlyAreaKm2"] > 0
    assert report["metrics"]["referenceOnlyAreaKm2"] == 0


def test_crosscheck_validation_recomputes_and_rejects_tampering(tmp_path):
    square = "77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90"
    candidate = _capture(tmp_path, "candidate-boundary", _kml("candidate", square))
    reference = _capture(tmp_path, "reference-boundary", _kml("reference", square))
    report = build_boundary_crosscheck(
        tmp_path, "bengaluru", candidate, reference, compared_at="2026-12-08",
    )
    output = tmp_path / "data/cities/bengaluru/metadata/boundary_crosscheck_report.json"
    output.write_bytes(canonical_json_bytes(report))

    assert validate_boundary_crosscheck(
        tmp_path, "bengaluru", output, candidate_sha256=report["candidate"]["sha256"],
    )["valid"] is True

    tampered = json.loads(output.read_text())
    tampered["metrics"]["intersectionOverUnion"] = 1.0
    tampered["metrics"]["candidateAreaKm2"] += 1
    output.write_bytes(canonical_json_bytes(tampered))
    result = validate_boundary_crosscheck(tmp_path, "bengaluru", output)

    assert result["valid"] is False
    assert any("deterministic recomputation" in error for error in result["errors"])
