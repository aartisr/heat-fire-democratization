from pathlib import Path

from core.boundary_candidate import inspect_boundary_candidate, kml_to_geojson


ROOT = Path(__file__).parents[1]
KML = b'''<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
<name>Test jurisdiction</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90
</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark></Document></kml>'''


def test_kml_candidate_converts_to_review_only_geojson():
    payload = kml_to_geojson(KML)

    assert payload["type"] == "FeatureCollection"
    assert payload["features"][0]["properties"] == {
        "name": "Test jurisdiction", "candidateOnly": True,
    }
    assert payload["features"][0]["geometry"]["type"] == "Polygon"


def test_boundary_candidate_reports_hash_geometry_area_and_never_promotes(tmp_path):
    candidate = tmp_path / "candidate.kml"
    candidate.write_bytes(KML)

    report, payload = inspect_boundary_candidate(ROOT, "bengaluru", candidate)

    assert report["valid"] is True
    assert report["registrationEligible"] is False
    assert report["candidateOnly"] is True
    assert len(report["sha256"]) == 64
    assert report["areaKm2"] > 0
    assert payload is not None


def test_boundary_candidate_rejects_entity_declarations():
    malicious = b'<!DOCTYPE kml [<!ENTITY x "expanded">]><kml xmlns="http://www.opengis.net/kml/2.2"><Placemark><name>&x;</name></Placemark></kml>'

    try:
        kml_to_geojson(malicious)
    except ValueError as exc:
        assert "entity declarations" in str(exc)
    else:
        raise AssertionError("Entity-bearing KML must be rejected")


def test_boundary_candidate_rejects_area_outside_declared_tolerance(tmp_path):
    candidate = tmp_path / "candidate.kml"
    candidate.write_bytes(KML)

    report, _ = inspect_boundary_candidate(
        ROOT, "bengaluru", candidate, expected_area_km2=686.82, area_tolerance_pct=5,
    )

    assert report["valid"] is False
    assert any("falls outside" in error for error in report["errors"])


def test_invalid_topology_requires_explicit_review_only_repair(tmp_path):
    bowtie = KML.replace(
        b"77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90",
        b"77.50,12.90 77.51,12.91 77.51,12.90 77.50,12.91 77.50,12.90",
    )
    candidate = tmp_path / "bowtie.kml"
    candidate.write_bytes(bowtie)

    rejected, rejected_payload = inspect_boundary_candidate(ROOT, "bengaluru", candidate)
    repaired, repaired_payload = inspect_boundary_candidate(
        ROOT, "bengaluru", candidate, repair_invalid=True,
    )

    assert rejected["valid"] is False
    assert rejected_payload is None
    assert repaired["valid"] is True
    assert repaired["sourceTopologyValid"] is False
    assert repaired["repairApplied"] is True
    assert repaired["repairs"][0]["method"].startswith("shapely.make_valid")
    assert repaired_payload["features"][0]["properties"]["topologyRepairApplied"] is True
