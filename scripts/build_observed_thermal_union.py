#!/usr/bin/env python3
"""Harmonize Landsat and ECOSTRESS candidate arrays without hiding provenance."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from affine import Affine
from rasterio.features import geometry_mask
from rasterio.warp import reproject


def build_union(landsat_metadata: Path, ecostress_metadata: Path, boundary_path: Path, output_dir: Path, city_id: str) -> dict[str, object]:
    landsat = json.loads(landsat_metadata.read_text(encoding="utf-8"))
    ecostress = json.loads(ecostress_metadata.read_text(encoding="utf-8"))
    lst_path = Path(landsat["arrayPath"])
    eco_path = Path(ecostress["arrayPath"])
    lst = np.load(lst_path if lst_path.is_absolute() else Path.cwd() / lst_path, mmap_mode="r")
    eco = np.load(eco_path if eco_path.is_absolute() else Path.cwd() / eco_path, mmap_mode="r")
    reprojected_lst = np.full(eco.shape, np.nan, dtype="float32")
    reproject(source=np.asarray(lst), destination=reprojected_lst, src_transform=Affine(*landsat["transform_wgs84"][:6]), src_crs=landsat["crs"], dst_transform=Affine(*ecostress["transform_wgs84"][:6]), dst_crs=ecostress["crs"], src_nodata=np.nan, dst_nodata=np.nan, resampling=1)
    lst_valid = np.isfinite(reprojected_lst)
    eco_valid = np.isfinite(eco)
    both = lst_valid & eco_valid
    difference = np.asarray(eco, dtype="float32") - reprojected_lst
    union = np.where(eco_valid, eco, reprojected_lst).astype("float32")
    source = np.zeros(eco.shape, dtype="uint8")
    source[lst_valid & ~eco_valid] = 1
    source[eco_valid] = 2
    source[both] = 3
    boundary_payload = json.loads(boundary_path.read_text(encoding="utf-8"))
    geometries = [feature["geometry"] for feature in boundary_payload["features"]] if boundary_payload.get("type") == "FeatureCollection" else [boundary_payload["geometry"]]
    boundary_mask = geometry_mask(geometries, out_shape=eco.shape, transform=Affine(*ecostress["transform_wgs84"][:6]), invert=True)
    union = np.where(boundary_mask, union, np.nan).astype("float32")
    source = np.where(boundary_mask, source, 0).astype("uint8")
    both = both & boundary_mask
    finite = union[np.isfinite(union)]
    output_dir.mkdir(parents=True, exist_ok=True)
    array_path = output_dir / f"{city_id}_observed_thermal_union_lst_celsius.npy"
    source_path = output_dir / f"{city_id}_observed_thermal_union_source.npy"
    metadata_path = output_dir / f"{city_id}_observed_thermal_union_metadata.json"
    np.save(array_path, union)
    np.save(source_path, source)
    study_area_pixels = int(ecostress.get("studyAreaPixelCount", ecostress.get("totalPixelCount", union.size)))
    metadata = {
        "cityId": city_id,
        "status": "candidate_not_promoted",
        "sourcePreference": "ECOSTRESS where valid; Landsat fallback where ECOSTRESS is missing",
        "sourceCodes": {"0": "no_valid_observation", "1": "landsat_only", "2": "ecostress_only", "3": "both_observed_ecostress_selected"},
        "landsatMetadata": str(landsat_metadata),
        "ecostressMetadata": str(ecostress_metadata),
        "shape": list(union.shape),
        "validPixelCount": int(finite.size),
        "totalPixelCount": int(union.size),
        "studyAreaPixelCount": study_area_pixels,
        "coverageFraction": float(finite.size / study_area_pixels) if study_area_pixels else 0.0,
        "landsatOnlyPixelCount": int((source == 1).sum()),
        "ecostressOnlyPixelCount": int((source == 2).sum()),
        "bothObservedPixelCount": int((source == 3).sum()),
        "noObservationPixelCount": int((source == 0).sum()),
        "overlapDifferenceMeanC": float(np.nanmean(difference[both])) if both.any() else None,
        "overlapDifferenceMedianC": float(np.nanmedian(difference[both])) if both.any() else None,
        "overlapDifferenceStdC": float(np.nanstd(difference[both])) if both.any() else None,
        "arrayPath": str(array_path),
        "sourcePath": str(source_path),
        "truthStatus": "observed_derived_union",
        "outputsPromoted": False,
        "limitations": ["Different acquisition times and spatial resolutions are preserved through source codes; values are not treated as one simultaneous measurement.", "This union is not near-surface air temperature or personal exposure.", "Graph overlays must remain blocked until overlap and sensitivity review passes."]
    }
    metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    return metadata


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--landsat-metadata", required=True, type=Path)
    parser.add_argument("--ecostress-metadata", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    result = build_union(args.landsat_metadata, args.ecostress_metadata, args.boundary, args.output_dir, args.city_id)
    print(json.dumps({k: result[k] for k in ("cityId", "shape", "validPixelCount", "coverageFraction", "landsatOnlyPixelCount", "ecostressOnlyPixelCount", "bothObservedPixelCount", "overlapDifferenceMeanC", "outputsPromoted")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
