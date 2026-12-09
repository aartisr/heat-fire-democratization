import json
from pathlib import Path

from scripts.compare_componentwise_partition_persistence import compare


def _feature(x0, x1, side=None):
    props = {"citywide": False, "componentId": "source-1", "spectralComponentId": "source-1-reduced-1"}
    if side is not None:
        props["fiedlerSide"] = side
    return {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [[[x0, 0], [x1, 0], [x1, 1], [x0, 1], [x0, 0]]]}, "properties": props}


def _candidate(root: Path, dimension: int, inverted: bool = False) -> Path:
    root.mkdir()
    source = root.parent / "source.json"
    source.write_text("{}")
    metadata = {
        "cityId": "test-city", "status": "componentwise_candidate_not_promoted", "outputsPromoted": False,
        "inputMetadata": str(source), "maxAnalyzedDimension": dimension,
    }
    (root / "overlay_candidate_metadata.json").write_text(json.dumps(metadata))
    sides = (1, 0) if inverted else (0, 1)
    fiedler = {"type": "FeatureCollection", "features": [_feature(0, 1, sides[0]), _feature(1, 2, sides[1])]}
    seam = {"type": "FeatureCollection", "features": [_feature(0.9, 1.1)]}
    (root / "fiedler_partition_candidate.geojson").write_text(json.dumps(fiedler))
    (root / "cheeger_candidate.geojson").write_text(json.dumps(seam))
    return root


def test_partition_persistence_is_orientation_invariant_and_non_promoting(tmp_path):
    left = _candidate(tmp_path / "left", 80)
    right = _candidate(tmp_path / "right", 120, inverted=True)
    result = compare([left, right])
    assert result["status"] == "geometry_persistence_passed_pending_independent_review"
    assert result["minimumPartitionAreaAgreement"] == 1
    assert result["minimumSeamOverlapCoefficient"] == 1
    assert result["comparisons"][0]["labelInversionApplied"] is True
    assert result["outputsPromoted"] is False
