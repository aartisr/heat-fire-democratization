#!/usr/bin/env python3
"""Build a strict-QA MODIS 1 km seasonal LST candidate for a city."""

from __future__ import annotations

import argparse
import json
import re
from pathlib import Path

import numpy as np
import rasterio
from pyhdf.SD import SD, SDC
from rasterio.features import geometry_mask
from rasterio.io import MemoryFile
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_geom


MODIS_TILE_METERS = 1111950.5196666666
MODIS_ORIGIN_X = -20015109.354
MODIS_ORIGIN_Y = 10007554.677
MODIS_CRS = "+proj=sinu +R=6371007.181 +nadgrids=@null +wktext +units=m +no_defs"
MODIS_RES_DEGREES = 1 / 120


def tile_transform(tile: str):
    match = re.fullmatch(r"h(\d{2})v(\d{2})", tile)
    if not match:
        raise ValueError(f"Unable to parse MODIS tile: {tile}")
    h, v = (int(value) for value in match.groups())
    return from_origin(
        MODIS_ORIGIN_X + h * MODIS_TILE_METERS,
        MODIS_ORIGIN_Y - v * MODIS_TILE_METERS,
        MODIS_TILE_METERS / 1200,
        MODIS_TILE_METERS / 1200,
    )


def granule_tile(path: Path) -> str:
    match = re.search(r"\.(h\d{2}v\d{2})\.", path.name)
    if not match:
        raise ValueError(f"Unable to parse MODIS tile from {path.name}")
    return match.group(1)


def read_lst(path: Path, qa_mode: str) -> np.ndarray:
    hdf = SD(str(path), SDC.READ)
    lst = np.asarray(hdf.select("LST_Day_1km").get(), dtype=np.float32)
    qc = np.asarray(hdf.select("QC_Day").get(), dtype=np.uint8)
    # Bits 0-1: mandatory QA; bits 2-3: data quality. Retain only the
    # highest-confidence observations and never fill missing pixels.
    if qa_mode == "strict":
        valid_qa = ((qc & 0b11) == 0) & (((qc >> 2) & 0b11) == 0)
    else:
        valid_qa = ((qc & 0b11) <= 1) & (((qc >> 2) & 0b11) <= 1)
    valid = (lst > 0) & (lst < 65535) & valid_qa
    return np.where(valid, lst * 0.02 - 273.15, np.nan).astype(np.float32)


def process(raw_dir: Path, boundary_path: Path, output_dir: Path, city_id: str, qa_mode: str) -> dict[str, object]:
    paths = sorted(raw_dir.glob("*.hdf"))
    if not paths:
        raise ValueError(f"No MODIS HDF files found in {raw_dir}")
    boundary = json.loads(boundary_path.read_text(encoding="utf-8"))
    geometries = [feature["geometry"] for feature in boundary["features"]] if boundary.get("type") == "FeatureCollection" else [boundary["geometry"]]
    bounds = [transform_geom("EPSG:4326", "EPSG:4326", geometry) for geometry in geometries]
    from shapely.geometry import shape
    min_lng = min(shape(geometry).bounds[0] for geometry in bounds)
    min_lat = min(shape(geometry).bounds[1] for geometry in bounds)
    max_lng = max(shape(geometry).bounds[2] for geometry in bounds)
    max_lat = max(shape(geometry).bounds[3] for geometry in bounds)
    width = int(np.ceil((max_lng - min_lng) / MODIS_RES_DEGREES))
    height = int(np.ceil((max_lat - min_lat) / MODIS_RES_DEGREES))
    transform = from_origin(min_lng, max_lat, MODIS_RES_DEGREES, MODIS_RES_DEGREES)
    boundary_mask = geometry_mask(geometries, out_shape=(height, width), transform=transform, invert=True)
    observations: list[np.ndarray] = []
    source_reports = []
    for path in paths:
        values = read_lst(path, qa_mode)
        profile = {"driver": "GTiff", "height": values.shape[0], "width": values.shape[1], "count": 1, "dtype": "float32", "crs": MODIS_CRS, "transform": tile_transform(granule_tile(path)), "nodata": np.nan}
        with MemoryFile() as memory:
            with memory.open(**profile) as source:
                source.write(values, 1)
                with WarpedVRT(source, crs="EPSG:4326", transform=transform, width=width, height=height, resampling=rasterio.enums.Resampling.nearest, src_nodata=np.nan, nodata=np.nan) as vrt:
                    warped = vrt.read(1)
        observed = np.isfinite(warped) & boundary_mask
        observations.append(np.where(observed, warped, np.nan))
        source_reports.append({"file": str(path), "tile": granule_tile(path), "validPixelCountOnCityGrid": int(observed.sum()), "truthStatus": "observed_qa_valid"})
    stack = np.stack(observations)
    composite = np.nanmedian(stack, axis=0).astype(np.float32)
    valid = np.isfinite(composite) & boundary_mask
    valid_scene_count = np.sum(np.isfinite(stack), axis=0).astype(np.uint8)
    output_dir.mkdir(parents=True, exist_ok=True)
    stem = f"modis_{city_id}_summer_2024_1km"
    array_path = output_dir / f"{stem}_lst_celsius.npy"
    count_path = output_dir / f"{stem}_valid_scene_count.npy"
    metadata_path = output_dir / f"{stem}_metadata.json"
    np.save(array_path, composite)
    np.save(count_path, valid_scene_count)
    metadata = {"cityId": city_id, "source": "NASA MODIS LST 8-day composite", "sensor": "MODIS", "qaMode": qa_mode, "resolutionM": 1000, "crs": "EPSG:4326", "transform_wgs84": list(transform), "bounds_wgs84": [min_lng, min_lat, max_lng, max_lat], "shape": [height, width], "validPixelCount": int(valid.sum()), "studyAreaPixelCount": int(boundary_mask.sum()), "coverageFraction": float(valid.sum() / boundary_mask.sum()), "observationCount": len(paths), "arrayPath": str(array_path), "validSceneCountPath": str(count_path), "sourceReports": source_reports, "truthStatus": "observed_derived_composite", "outputsPromoted": False, "citywide": False, "limitations": ["MODIS land-surface temperature is not near-surface air temperature or personal exposure.", "The citywide backbone is supported at approximately 1 km, not Landsat/ECOSTRESS resolution.", f"QA mode '{qa_mode}' leaves no-observation cells explicit; no gaps are imputed.", "Citywide graph promotion remains blocked until coverage, resolution, and sensitivity review pass."]}
    metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: metadata[k] for k in ("cityId", "shape", "validPixelCount", "coverageFraction", "observationCount", "outputsPromoted")}, indent=2))
    return metadata


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--qa-mode", choices=("strict", "usable"), default="strict")
    args = parser.parse_args()
    process(args.raw_dir, args.boundary, args.output_dir, args.city_id, args.qa_mode)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
