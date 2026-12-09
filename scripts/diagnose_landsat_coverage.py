#!/usr/bin/env python3
"""Diagnose Landsat thermal coverage before and after the city processing mask."""

from __future__ import annotations

import argparse
import json
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.mask import mask
from rasterio.warp import transform_geom

from scripts.process_landsat_surface_temperature import QA_BITS_TO_MASK, load_boundary, load_scene, sign_planetary_computer_href


def diagnose(inventory: Path, scene_id: str, boundary: Path) -> dict[str, object]:
    scene = load_scene(inventory, scene_id)
    st_href = sign_planetary_computer_href(scene["assets"]["lwir11"]["href"])
    qa_href = sign_planetary_computer_href(scene["assets"]["qa_pixel"]["href"])
    radsat_href = sign_planetary_computer_href(scene["assets"]["qa_radsat"]["href"])
    geometries = [item["geometry"] for item in load_boundary(boundary) if item.get("geometry")]
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        with rasterio.open(st_href) as st_src:
            projected = [transform_geom("EPSG:4326", st_src.crs, geometry) for geometry in geometries]
            st_data, transform = mask(st_src, projected, crop=True, filled=False)
            with rasterio.open(qa_href) as qa_src:
                qa_data, _ = mask(qa_src, projected, crop=True, filled=False)
            with rasterio.open(radsat_href) as radsat_src:
                radsat_data, _ = mask(radsat_src, projected, crop=True, filled=False)
    st = st_data[0]
    qa = qa_data[0]
    radsat = radsat_data[0]
    st_mask = np.ma.getmaskarray(st)
    qa_mask = np.ma.getmaskarray(qa)
    radsat_mask = np.ma.getmaskarray(radsat)
    qa_values = np.asarray(qa.filled(0), dtype=np.uint16)
    inside_boundary = geometry_mask(projected, out_shape=st.shape, transform=transform, invert=True)
    valid_st = (~st_mask) & np.isfinite(np.asarray(st))
    valid_qa_window = ~qa_mask
    invalid_by_bit = {str(bit): int(((qa_values & (1 << bit)) != 0).sum()) for bit in range(6)}
    qa_invalid = (qa_values & QA_BITS_TO_MASK) != 0
    radsat_invalid = np.asarray(radsat.filled(0), dtype=np.uint16) != 0
    valid = valid_st & valid_qa_window & ~radsat_mask & ~qa_invalid & ~radsat_invalid
    boundary_pixels = int(inside_boundary.sum())
    row_counts = valid.sum(axis=1)
    return {
        "sceneId": scene_id,
        "shape": list(valid.shape),
        "stMaskedPixels": int(st_mask.sum()),
        "qaMaskedPixels": int(qa_mask.sum()),
        "qaInvalidPixelsAnyBits": int(qa_invalid.sum()),
        "qaRadsatInvalidPixels": int(radsat_invalid.sum()),
        "qaInvalidByBit": invalid_by_bit,
        "validPixelsBeforeReprojection": int(valid.sum()),
        "validFractionBeforeReprojection": float(valid.mean()),
        "boundaryPixelsBeforeReprojection": boundary_pixels,
        "validFractionWithinBoundary": float(valid.sum() / boundary_pixels) if boundary_pixels else 0.0,
        "acquiredAt": scene.get("properties", {}).get("datetime"),
        "validRowRangeBeforeReprojection": [int(np.where(row_counts > 0)[0][0]), int(np.where(row_counts > 0)[0][-1])] if np.any(row_counts > 0) else None,
        "sourceTransform": list(transform),
        "interpretation": "This report describes the clipped source window before reprojection; it does not promote a thermal surface.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True, type=Path)
    parser.add_argument("--scene-id", required=True)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    report = diagnose(args.inventory, args.scene_id, args.boundary)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
