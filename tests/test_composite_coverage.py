import json

import numpy as np
from shapely.geometry import mapping, box

from scripts.validate_composite_coverage import validate


def test_coverage_is_measured_against_study_boundary(tmp_path):
    array_path = tmp_path / "thermal.npy"
    metadata_path = tmp_path / "metadata.json"
    boundary_path = tmp_path / "boundary.geojson"
    output_path = tmp_path / "coverage.json"
    np.save(array_path, np.array([[1.0, np.nan], [2.0, 3.0]], dtype="float32"))
    metadata_path.write_text(json.dumps({"cityId": "test-city", "arrayPath": str(array_path), "transform_wgs84": [1, 0, 0, 0, -1, 2], "sceneIds": ["scene"]}))
    boundary_path.write_text(json.dumps({"type": "FeatureCollection", "features": [{"type": "Feature", "geometry": mapping(box(0, 0, 2, 2)), "properties": {}}]}))
    report = validate(metadata_path, boundary_path, output_path)
    assert report["coverageFractionOfRaster"] == 0.75
    assert report["coverageFractionOfStudyArea"] == 0.75
    assert output_path.exists()
