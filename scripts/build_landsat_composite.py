#!/usr/bin/env python3
"""Build a non-promoted, provenance-preserving Landsat LST composite.

Each input scene is processed with the existing QA contract. Valid Celsius
pixels are combined by median; invalid pixels are never filled from invented
values. The composite is written to a caller-selected directory so registered
city artifacts remain unchanged until review passes.
"""

from __future__ import annotations

import argparse
import json
import tempfile
from pathlib import Path

import numpy as np
import rasterio
from affine import Affine
from rasterio.features import geometry_mask
from rasterio.transform import from_origin
from rasterio.warp import reproject

from scripts.process_landsat_surface_temperature import process_scene


def build_composite(inventory: Path, scene_ids: list[str], boundary: Path, output_dir: Path, city_id: str) -> dict[str, object]:
    if len(scene_ids) < 2:
        raise ValueError("A composite requires at least two scene IDs.")
    with tempfile.TemporaryDirectory(prefix=f"{city_id}-landsat-scenes-") as temp_name:
        temp_root = Path(temp_name)
        processed = []
        for scene_id in scene_ids:
            scene_dir = temp_root / scene_id.lower()
            processed.append(process_scene(inventory, scene_id, boundary, scene_dir, city_id, sign_assets=True))

        target = processed[0]
        target_crs = target["crs"]
        # Scenes from different WRS paths can cover different parts of one
        # city. Build a union grid instead of anchoring the composite to the
        # first scene's footprint.
        bounds = [item["bounds_wgs84"] for item in processed]
        min_x = min(item[0] for item in bounds)
        min_y = min(item[1] for item in bounds)
        max_x = max(item[2] for item in bounds)
        max_y = max(item[3] for item in bounds)
        resolutions = [(abs(item["transform_wgs84"][0]), abs(item["transform_wgs84"][4])) for item in processed]
        resolution_x = min(item[0] for item in resolutions)
        resolution_y = min(item[1] for item in resolutions)
        target_width = int(np.ceil((max_x - min_x) / resolution_x))
        target_height = int(np.ceil((max_y - min_y) / resolution_y))
        target_shape = (target_height, target_width)
        target_transform = from_origin(min_x, max_y, resolution_x, resolution_y)
        aligned = []
        for metadata in processed:
            source = np.load(metadata["arrayPath"])
            if tuple(source.shape) == target_shape and metadata["transform_wgs84"] == target["transform_wgs84"]:
                aligned.append(source)
                continue
            destination = np.full(target_shape, np.nan, dtype="float32")
            reproject(
                source=source.astype("float32"),
                destination=destination,
                src_transform=Affine(*metadata["transform_wgs84"][:6]),
                src_crs=metadata["crs"],
                dst_transform=target_transform,
                dst_crs=target_crs,
                src_nodata=np.nan,
                dst_nodata=np.nan,
                resampling=rasterio.enums.Resampling.nearest,
            )
            aligned.append(destination)

        stack = np.stack(aligned, axis=0)
        valid_count = np.isfinite(stack).sum(axis=0).astype("uint8")
        composite = np.where(valid_count > 0, np.nanmedian(stack, axis=0), np.nan).astype("float32")
        finite = composite[np.isfinite(composite)]
        boundary_payload = json.loads(boundary.read_text(encoding="utf-8"))
        boundary_features = boundary_payload.get("features", []) if boundary_payload.get("type") == "FeatureCollection" else [boundary_payload]
        boundary_geometries = [feature["geometry"] for feature in boundary_features if feature.get("geometry")]
        boundary_mask = geometry_mask(boundary_geometries, out_shape=target_shape, transform=target_transform, invert=True)
        finite_within_boundary = np.isfinite(composite) & boundary_mask
        study_area_pixel_count = int(boundary_mask.sum())
        output_dir.mkdir(parents=True, exist_ok=True)
        stem = f"landsat_summer_{city_id}_median_composite"
        array_path = output_dir / f"{stem}_lst_celsius.npy"
        count_path = output_dir / f"{stem}_valid_scene_count.npy"
        metadata_path = output_dir / f"{stem}_metadata.json"
        np.save(array_path, composite)
        np.save(count_path, valid_count)
        metadata = {
            "cityId": city_id,
            "source": "Landsat Collection 2 Level-2 Surface Temperature multi-scene median composite",
            "provider": "USGS/NASA via Microsoft Planetary Computer public mirror",
            "sceneIds": scene_ids,
            "sceneMetadata": [
                {
                    "sceneId": item["sceneId"],
                    "capturedAt": item["capturedAt"],
                    "sourceCrs": item["sourceCrs"],
                    "qaMaskBitsExcluded": item["qaMaskBitsExcluded"],
                    "coverageFraction": item["coverageFraction"],
                    "bounds_wgs84": item["bounds_wgs84"],
                }
                for item in processed
            ],
            "compositeRule": "per-pixel median of QA-valid Celsius LST values; pixels invalid in every scene remain NaN",
            "units": "degrees Celsius",
            "conversion": "C = DN * 0.00341802 + 149.0 - 273.15, applied before the per-pixel median",
            "sourceResolutionM": 100,
            "resampling": "nearest for reprojection; median across scenes",
            "qaMaskBitsExcluded": [0, 1, 2, 3, 4, 5],
            "crs": target_crs,
            "transform_wgs84": list(target_transform),
            "shape": list(composite.shape),
            "validPixelCount": int(finite.size),
            "totalPixelCount": int(composite.size),
            "coverageFraction": float(finite_within_boundary.sum() / study_area_pixel_count) if study_area_pixel_count else 0.0,
            "studyAreaPixelCount": study_area_pixel_count,
            "validSceneCountPath": str(count_path),
            "arrayPath": str(array_path),
            "truthStatus": "observed_derived_composite",
            "outputsPromoted": False,
            "limitations": [
                "Land-surface temperature is not near-surface air temperature or personal exposure.",
                "A multi-scene median reduces single-scene gaps but is not a seasonal or citywide exposure estimate.",
                "Scene dates and per-pixel valid-scene counts must remain visible in downstream interpretation.",
            ],
        }
        metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
        return metadata


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True, type=Path)
    parser.add_argument("--scene-id", action="append", required=True)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    args = parser.parse_args()
    metadata = build_composite(args.inventory, args.scene_id, args.boundary, args.output_dir, args.city_id)
    print(json.dumps({k: metadata[k] for k in ("cityId", "sceneIds", "shape", "validPixelCount", "coverageFraction", "outputsPromoted")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
