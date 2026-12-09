from pathlib import Path
from hashlib import sha256
import json
import sys

import pytest

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from core.boundary_candidate import inspect_boundary_candidate


BOUNDARY_KML = b'''<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark>
<name>Test jurisdiction</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
77.50,12.90 77.51,12.90 77.51,12.91 77.50,12.91 77.50,12.90
</coordinates></LinearRing></outerBoundaryIs></Polygon>
</Placemark></Document></kml>'''


def write_test_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")


@pytest.fixture
def approved_boundary_repo(tmp_path: Path) -> Path:
    city_root = tmp_path / "data/cities/bengaluru"
    source_path = city_root / "sources/boundary.kml"
    source_path.parent.mkdir(parents=True)
    source_path.write_bytes(BOUNDARY_KML)
    report, geojson = inspect_boundary_candidate(ROOT, "bengaluru", source_path)
    derived_path = city_root / "boundary/candidate.geojson"
    write_test_json(derived_path, geojson)
    report_path = city_root / "metadata/boundary_candidate_report.json"
    write_test_json(report_path, report)
    write_test_json(city_root / "metadata/jurisdiction_decision.json", {
        "schemaVersion": 1, "cityId": "bengaluru", "status": "selected",
        "selectedJurisdiction": {"id": "greater-bengaluru-area", "type": "greater_bengaluru_area"},
    })
    write_test_json(city_root / "metadata/boundary_promotion.json", {
        "schemaVersion": 1,
        "cityId": "bengaluru",
        "status": "approved",
        "source": {
            "sourceUrl": "https://example.gov/boundary.kml",
            "publisher": "Example government authority",
            "licenseOrReuseTerms": "Public domain",
            "retrievedAt": "2026-12-08",
            "artifact": "data/cities/bengaluru/sources/boundary.kml",
            "sha256": sha256(BOUNDARY_KML).hexdigest(),
        },
        "jurisdiction": {
            "id": "greater-bengaluru-area", "type": "greater_bengaluru_area",
            "authority": "Example government authority",
            "notificationOrDatasetVersion": "Notification 1",
            "authoritativeCrosscheckUrl": "https://example.gov/notification",
            "crosscheckResult": "matched", "crosscheckedAt": "2026-12-08",
        },
        "transformation": {
            "sourceCrs": "EPSG:4326", "targetCrs": "EPSG:4326",
            "method": "KML polygon coordinates converted without simplification",
            "derivedArtifact": "data/cities/bengaluru/boundary/candidate.geojson",
            "derivedSha256": sha256(derived_path.read_bytes()).hexdigest(),
        },
        "validation": {
            "candidateReport": "data/cities/bengaluru/metadata/boundary_candidate_report.json",
            "areaCheck": "passed", "topologyCheck": "passed", "boundsCheck": "passed",
        },
        "reviews": [
            {"type": review_type, "decision": "approved", "reviewer": "reviewer", "reviewedAt": "2026-12-08", "evidence": "Recorded review evidence"}
            for review_type in ("jurisdiction_scope", "reuse_terms", "geometry_qa")
        ],
    })
    return tmp_path


@pytest.fixture
def base_thermal_plan() -> dict[str, object]:
    return {
        "schemaVersion": 1, "cityId": "bengaluru", "status": "blocked_by_boundary",
        "truthStatus": "planned_not_observed", "outputsPromoted": False,
        "blockingReasons": ["Boundary is not ready."],
        "candidates": [{
            "id": "landsat", "role": "primary", "adapter": "landsat_c2_l2_st",
            "provider": "USGS", "product": "Landsat Collection 2 Level-2 Surface Temperature",
            "sourceUrl": "https://example.gov/landsat",
            "requiredAssets": ["ST_B10", "QA_PIXEL", "QA_RADSAT"],
            "sourceUnits": "kelvin", "targetUnits": "degrees Celsius",
            "qualityMaskRule": "Apply QA bits.", "outputsPromoted": False,
        }],
        "discoveryPolicy": {
            "dateWindow": None,
            "rankBy": "qa_valid_boundary_coverage_then_recency",
            "reportedCloudCoverIsSelectionProof": False, "autoPromoteScenes": False,
        },
        "sceneInventory": None,
    }
