#!/usr/bin/env python3
"""Process downloaded ECOSTRESS L2T assets into a city candidate surface."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.merge import merge
from rasterio.transform import array_bounds
from rasterio.vrt import WarpedVRT
from rasterio.warp import calculate_default_transform, reproject, transform_geom, transform_bounds
from shapely.geometry import shape

from core.ecostress_acquisition import validate_download_manifest


def process(
    raw_dir: Path,
    boundary_path: Path,
    output_dir: Path,
    city_id: str,
    *,
    download_manifest: Path,
) -> dict[str, object]:
    manifest_validation = validate_download_manifest(download_manifest, city_id=city_id)
    if not manifest_validation["contractValid"]:
        raise ValueError("Invalid ECOSTRESS download manifest: " + "; ".join(manifest_validation["errors"]))
    expected_files = {path.resolve() for path in manifest_validation["files"]}
    raw_root = raw_dir.resolve()
    if any(raw_root not in path.parents for path in expected_files):
        raise ValueError("Every manifest asset must be inside the declared raw directory")
    captured_at = manifest_validation["capturedAt"]
    from core.ecostress_acquisition import file_sha256
    manifest_sha256 = file_sha256(download_manifest)
    lst_paths = sorted(raw_dir.glob("*_lst.tif"))
    if not lst_paths:
        raise ValueError(f"No ECOSTRESS LST files found in {raw_dir}")
    actual_assets = {
        path.resolve()
        for suffix in ("*_lst.tif", "*_qc.tif", "*_cloud.tif", "*_water.tif")
        for path in raw_dir.glob(suffix)
    }
    if actual_assets != expected_files:
        raise ValueError("Raw directory assets must exactly match the checksum-bound download manifest")
    geometries = json.loads(boundary_path.read_text(encoding="utf-8"))
    if geometries.get("type") == "FeatureCollection":
        geometries = [feature["geometry"] for feature in geometries["features"]]
    else:
        geometries = [geometries["geometry"]]
    min_lng, min_lat, max_lng, max_lat = shape(geometries[0]).bounds
    center_lng = (min_lng + max_lng) / 2
    center_lat = (min_lat + max_lat) / 2
    utm_zone = int((center_lng + 180) // 6) + 1
    target_crs = f"EPSG:{32600 + utm_zone if center_lat >= 0 else 32700 + utm_zone}"
    datasets = []
    source_reports = []
    for lst_path in lst_paths:
        prefix = lst_path.name.removesuffix("_lst.tif")
        paths = {kind: raw_dir / f"{prefix}_{kind}.tif" for kind in ("qc", "cloud", "water")}
        if not all(path.exists() for path in paths.values()):
            raise ValueError(f"Missing companion asset for {prefix}")
        with rasterio.open(lst_path) as lst_ds, rasterio.open(paths["qc"]) as qc_ds, rasterio.open(paths["cloud"]) as cloud_ds, rasterio.open(paths["water"]) as water_ds:
            lst = lst_ds.read(1, masked=True).filled(np.nan).astype("float32")
            qc = qc_ds.read(1).astype("uint16")
            cloud = cloud_ds.read(1)
            water = water_ds.read(1)
            # ECOSTRESS L2T V002 uses the mandatory two-bit QC flag; cloud is
            # a separate product layer and must not be inferred from QC.
            valid = np.isfinite(lst) & ((qc & 0b11) == 0) & (cloud == 0) & (water == 0)
            celsius = np.where(valid, lst - 273.15, np.nan).astype("float32")
            profile = lst_ds.profile.copy()
            profile.update(dtype="float32", count=1, nodata=np.nan)
            mem = rasterio.io.MemoryFile()
            writer = mem.open(**profile)
            writer.write(celsius, 1)
            writer.close()
            # WarpedVRT requires read-only sources. Reopening the in-memory
            # dataset avoids Rasterio's deprecated update-mode VRT behavior.
            datasets.append((mem, mem.open()))
            source_reports.append({"granuleId": prefix, "validPixelCount": int(valid.sum()), "totalPixelCount": int(valid.size), "validFraction": float(valid.mean()), "crs": str(lst_ds.crs), "bounds": list(lst_ds.bounds), "qcRule": "(QC & 3) == 0", "cloudRule": "cloud == 0", "waterRule": "water == 0"})
    # ECOSTRESS tiles can straddle UTM zones. Normalize each valid surface to
    # the city's target UTM zone before mosaicking; merging mixed CRSs directly
    # silently misplaces tiles and can erase valid coverage at the boundary.
    warped = [WarpedVRT(ds, crs=target_crs, resampling=rasterio.enums.Resampling.nearest, src_nodata=np.nan, nodata=np.nan) for _, ds in datasets]
    mosaic, mosaic_transform = merge(warped, nodata=np.nan)
    mosaic = mosaic[0]
    mosaic_crs = target_crs
    left, bottom, right, top = array_bounds(mosaic.shape[0], mosaic.shape[1], mosaic_transform)
    dst_crs = "EPSG:4326"
    dst_transform, dst_width, dst_height = calculate_default_transform(mosaic_crs, dst_crs, mosaic.shape[1], mosaic.shape[0], left, bottom, right, top)
    reprojected = np.full((dst_height, dst_width), np.nan, dtype="float32")
    reproject(source=mosaic, destination=reprojected, src_transform=mosaic_transform, src_crs=mosaic_crs, dst_transform=dst_transform, dst_crs=dst_crs, src_nodata=np.nan, dst_nodata=np.nan, resampling=rasterio.enums.Resampling.nearest)
    boundary_mask = geometry_mask([transform_geom("EPSG:4326", dst_crs, geometry) for geometry in geometries], out_shape=reprojected.shape, transform=dst_transform, invert=True)
    result = np.where(boundary_mask, reprojected, np.nan).astype("float32")
    finite = result[np.isfinite(result)]
    if not finite.size:
        raise ValueError(f"No valid ECOSTRESS pixels remain after {city_id} boundary masking")
    output_dir.mkdir(parents=True, exist_ok=True)
    stem = f"ecostress_{city_id}_candidate"
    array_path = output_dir / f"{stem}_lst_celsius.npy"
    mask_path = output_dir / f"{stem}_valid_mask.npy"
    metadata_path = output_dir / f"{stem}_metadata.json"
    np.save(array_path, result)
    np.save(mask_path, np.isfinite(result))
    study_area_pixels = int(boundary_mask.sum())
    metadata = {"cityId": city_id, "source": "NASA ECOSTRESS ECO_L2T_LSTE.002", "sensor": "ECOSTRESS", "capturedAt": captured_at, "downloadManifest": str(download_manifest) if download_manifest else None, "downloadManifestSha256": manifest_sha256, "crs": dst_crs, "transform_wgs84": list(dst_transform), "bounds_wgs84": list(transform_bounds(dst_crs, dst_crs, *array_bounds(result.shape[0], result.shape[1], dst_transform))), "shape": list(result.shape), "validPixelCount": int(finite.size), "totalPixelCount": int(result.size), "studyAreaPixelCount": study_area_pixels, "coverageFraction": float(finite.size / study_area_pixels) if study_area_pixels else 0.0, "units": "degrees Celsius", "conversion": "LST Kelvin - 273.15", "sourceReports": source_reports, "arrayPath": str(array_path), "validMaskPath": str(mask_path), "truthStatus": "observed_candidate", "outputsPromoted": False, "limitations": ["Instantaneous ECOSTRESS land-surface temperature, not air temperature or personal exposure.", "Candidate contains exactly one selected overpass and uses strict QC/cloud/water masking.", f"Coverage fraction is computed within the {city_id} boundary, not across the full tile mosaic.", f"Not yet harmonized with Landsat or registered as a production {city_id} source."]}
    metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    for vrt in warped:
        vrt.close()
    for mem, ds in datasets:
        ds.close(); mem.close()
    return metadata


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw-dir", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--download-manifest", required=True, type=Path)
    args = parser.parse_args()
    metadata = process(
        args.raw_dir,
        args.boundary,
        args.output_dir,
        args.city_id,
        download_manifest=args.download_manifest,
    )
    print(json.dumps({k: metadata[k] for k in ("cityId", "shape", "validPixelCount", "coverageFraction", "outputsPromoted")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
