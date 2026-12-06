#!/usr/bin/env python3
"""Measure thermal coverage against a city's actual boundary, not its raster box."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from affine import Affine
from rasterio.features import geometry_mask


def validate(metadata_path: Path, boundary_path: Path, output_path: Path) -> dict[str, object]:
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    array = np.load(Path(metadata["arrayPath"]))
    boundary = json.loads(boundary_path.read_text(encoding="utf-8"))
    geometries = [feature["geometry"] for feature in boundary.get("features", []) if feature.get("geometry")]
    study_mask = geometry_mask(
        geometries,
        out_shape=array.shape,
        transform=Affine(*metadata["transform_wgs84"][:6]),
        invert=True,
    )
    valid = np.isfinite(array)
    study_pixels = int(study_mask.sum())
    valid_study_pixels = int((valid & study_mask).sum())
    report = {
        "cityId": metadata.get("cityId"),
        "metadataPath": str(metadata_path),
        "sceneIds": metadata.get("sceneIds", []),
        "rasterPixelCount": int(array.size),
        "rasterValidPixelCount": int(valid.sum()),
        "studyAreaPixelCount": study_pixels,
        "validStudyAreaPixelCount": valid_study_pixels,
        "coverageFractionOfRaster": float(valid.sum() / array.size) if array.size else 0.0,
        "coverageFractionOfStudyArea": float(valid_study_pixels / study_pixels) if study_pixels else 0.0,
        "truthStatus": metadata.get("truthStatus"),
        "limitations": [
            "Coverage is measured against the registered municipal boundary, not the rectangular raster extent.",
            "Valid land-surface temperature is not air temperature or personal exposure.",
            "A multi-scene median is an observed-derived composite, not a seasonal exposure estimate.",
        ],
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(validate(args.metadata, args.boundary, args.output), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
