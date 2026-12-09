#!/usr/bin/env python3
"""Process one official Landsat C2 L2 ST scene into a city-scoped analysis array.

The script intentionally requires an explicit STAC item, boundary, and output
directory. It never invents a scene or silently uses another city's raster.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from rasterio.features import geometry_mask
from rasterio.mask import mask
from rasterio.transform import array_bounds
from rasterio.warp import calculate_default_transform, reproject, transform_bounds, transform_geom


ST_SCALE = 0.00341802
ST_OFFSET_K = 149.0
QA_BITS_TO_MASK = sum(1 << bit for bit in (0, 1, 2, 3, 4, 5))


def load_scene_inventory(inventory_path: Path) -> dict[str, Any]:
    """Resolve a raw STAC inventory or its checksum-bound city manifest."""
    payload = json.loads(inventory_path.read_text(encoding="utf-8"))
    if payload.get("type") == "FeatureCollection" and isinstance(payload.get("features"), list):
        return payload
    if payload.get("schemaVersion") != 1 or payload.get("truthStatus") != "provider_metadata_not_observations":
        raise ValueError(f"{inventory_path} is not a supported Landsat inventory.")

    city_id = str(payload.get("cityId", "")).strip()
    providers = payload.get("providers")
    if not city_id or not isinstance(providers, list):
        raise ValueError("City inventory manifest is missing its city identity or provider records.")
    record = next((item for item in providers if item.get("adapter") == "landsat_c2_l2_st"), None)
    if not isinstance(record, dict):
        raise ValueError("City inventory manifest has no Landsat C2 L2 ST provider response.")

    relative = str(record.get("response", "")).lstrip("/")
    expected_prefix = f"data/cities/{city_id}/thermal/provider_responses/"
    expected_hash = str(record.get("responseSha256", ""))
    if not relative.startswith(expected_prefix) or len(expected_hash) != 64:
        raise ValueError("Landsat response reference violates the city-scoped checksum contract.")
    repo_root = Path(__file__).resolve().parents[1]
    response_path = (repo_root / relative).resolve()
    if repo_root != response_path and repo_root not in response_path.parents:
        raise ValueError("Landsat provider response resolves outside the repository.")
    response_bytes = response_path.read_bytes()
    if hashlib.sha256(response_bytes).hexdigest() != expected_hash:
        raise ValueError("Landsat provider response checksum does not match the registered inventory.")
    response = json.loads(response_bytes)
    if response.get("type") != "FeatureCollection" or not isinstance(response.get("features"), list):
        raise ValueError("Registered Landsat response is not a STAC FeatureCollection.")
    if len(response["features"]) != record.get("resultCount"):
        raise ValueError("Registered Landsat response count does not match the inventory manifest.")
    return response


def load_scene(inventory_path: Path, scene_id: str) -> dict[str, Any]:
    payload = load_scene_inventory(inventory_path)
    for feature in payload.get("features", []):
        if feature.get("id") == scene_id:
            return feature
    raise ValueError(f"Scene {scene_id!r} was not found in {inventory_path}.")


def load_boundary(path: Path) -> list[dict[str, Any]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if payload.get("type") == "Feature":
        return [payload]
    if payload.get("type") == "FeatureCollection" and payload.get("features"):
        return list(payload["features"])
    raise ValueError("Boundary must be a non-empty GeoJSON Feature or FeatureCollection.")


def sign_planetary_computer_href(href: str) -> str:
    if "blob.core.windows.net" not in href or "?" in href:
        return href
    with urllib.request.urlopen(
        "https://planetarycomputer.microsoft.com/api/sas/v1/token/landsat-c2-l2", timeout=30
    ) as response:
        token = json.load(response)["token"]
    return f"{href}?{token}"


def process_scene(
    inventory_path: Path,
    scene_id: str,
    boundary_path: Path,
    output_dir: Path,
    city_id: str,
    sign_assets: bool = False,
    approval: dict[str, Any] | None = None,
) -> dict[str, Any]:
    scene = load_scene(inventory_path, scene_id)
    assets = scene.get("assets", {})
    st_href = assets.get("lwir11", {}).get("href")
    qa_href = assets.get("qa_pixel", {}).get("href")
    radsat_href = assets.get("qa_radsat", {}).get("href")
    if not st_href or not qa_href or not radsat_href:
        raise ValueError("The selected scene must expose lwir11, qa_pixel, and qa_radsat assets.")

    source_st_href = st_href
    source_qa_href = qa_href
    source_radsat_href = radsat_href
    if sign_assets:
        st_href = sign_planetary_computer_href(st_href)
        qa_href = sign_planetary_computer_href(qa_href)
        radsat_href = sign_planetary_computer_href(radsat_href)
    features = load_boundary(boundary_path)
    geometries = [feature["geometry"] for feature in features if feature.get("geometry")]
    if not geometries:
        raise ValueError("Boundary has no usable geometries.")

    source_crs = None
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"):
        with rasterio.open(st_href) as st_src:
            source_crs = st_src.crs
            projected_geometries = [transform_geom("EPSG:4326", st_src.crs, geometry) for geometry in geometries]
            st_data, st_transform = mask(st_src, projected_geometries, crop=True, filled=False)
            st_band = st_data[0]
            with rasterio.open(qa_href) as qa_src:
                qa_data, _ = mask(qa_src, projected_geometries, crop=True, filled=False)
                qa_band = qa_data[0]
            with rasterio.open(radsat_href) as radsat_src:
                radsat_data, _ = mask(radsat_src, projected_geometries, crop=True, filled=False)
                radsat_band = radsat_data[0]

    if st_band.shape != qa_band.shape or st_band.shape != radsat_band.shape:
        raise ValueError(f"ST, QA_PIXEL, and QA_RADSAT windows differ: {st_band.shape}, {qa_band.shape}, {radsat_band.shape}.")

    qa_invalid = (qa_band.astype(np.uint16) & QA_BITS_TO_MASK) != 0
    radsat_invalid = radsat_band.astype(np.uint16) != 0
    st_kelvin = st_band.astype(np.float32) * ST_SCALE + ST_OFFSET_K
    st_celsius = st_kelvin - 273.15
    source_valid = (~np.ma.getmaskarray(st_band)) & (~np.ma.getmaskarray(qa_band)) & (~np.ma.getmaskarray(radsat_band)) & (~qa_invalid) & (~radsat_invalid) & np.isfinite(st_celsius)
    source_valid &= (st_celsius > -80.0) & (st_celsius < 80.0)

    source_bounds = array_bounds(st_band.shape[0], st_band.shape[1], st_transform)
    output_crs = "EPSG:4326"
    output_transform, output_width, output_height = calculate_default_transform(
        source_crs,
        output_crs,
        st_band.shape[1],
        st_band.shape[0],
        *source_bounds,
    )
    output = np.full((output_height, output_width), np.nan, dtype=np.float32)
    output_valid = np.zeros((output_height, output_width), dtype=np.uint8)
    reproject(
        source=np.where(source_valid, st_celsius, np.nan).astype(np.float32),
        destination=output,
        src_transform=st_transform,
        src_crs=source_crs,
        dst_transform=output_transform,
        dst_crs=output_crs,
        src_nodata=np.nan,
        dst_nodata=np.nan,
        resampling=rasterio.enums.Resampling.nearest,
    )
    reproject(
        source=source_valid.astype(np.uint8),
        destination=output_valid,
        src_transform=st_transform,
        src_crs=source_crs,
        dst_transform=output_transform,
        dst_crs=output_crs,
        src_nodata=0,
        dst_nodata=0,
        resampling=rasterio.enums.Resampling.nearest,
    )
    boundary_mask = geometry_mask(
        geometries,
        out_shape=output.shape,
        transform=output_transform,
        invert=True,
    )
    valid = (output_valid.astype(bool)) & boundary_mask & np.isfinite(output)
    result = np.where(valid, output, np.nan).astype(np.float32)
    finite = result[np.isfinite(result)]
    if finite.size == 0:
        raise ValueError("No valid thermal pixels remained after boundary and QA masking.")

    output_dir.mkdir(parents=True, exist_ok=True)
    stem = scene_id.lower()
    array_path = output_dir / f"{stem}_lst_celsius.npy"
    mask_path = output_dir / f"{stem}_valid_mask.npy"
    metadata_path = output_dir / f"{stem}_metadata.json"
    np.save(array_path, result)
    np.save(mask_path, valid)
    metadata = {
        "cityId": city_id,
        "sceneId": scene_id,
        "source": "Landsat Collection 2 Level-2 Surface Temperature",
        "provider": "USGS LandsatLook STAC",
        "sourceUrl": "https://landsatlook.usgs.gov/stac-server/collections/landsat-c2l2-st/items",
        "sceneAssetUrl": source_st_href,
        "qaAssetUrl": source_qa_href,
        "qaRadsatAssetUrl": source_radsat_href,
        "accessMirror": "Microsoft Planetary Computer public SAS access for the official USGS/NASA product",
        "capturedAt": scene.get("properties", {}).get("datetime"),
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "crs": output_crs,
        "sourceCrs": str(source_crs),
        "sourceResolutionM": 100,
        "bounds_wgs84": list(transform_bounds(source_crs, output_crs, *source_bounds)),
        "transform_wgs84": list(output_transform),
        "gridResolutionDegrees": [abs(output_transform.a), abs(output_transform.e)],
        "resampling": "nearest",
        "units": "degrees Celsius",
        "conversion": "C = DN * 0.00341802 + 149.0 - 273.15",
        "qaMaskBitsExcluded": [0, 1, 2, 3, 4, 5],
        "shape": list(result.shape),
        "validPixelCount": int(finite.size),
        "totalPixelCount": int(result.size),
        "coverageFraction": float(finite.size / result.size),
        "boundaryPixelCount": int(boundary_mask.sum()),
        "coverageFractionWithinBoundary": float(finite.size / boundary_mask.sum()),
        "minTempC": float(np.min(finite)),
        "maxTempC": float(np.max(finite)),
        "meanTempC": float(np.mean(finite)),
        "stdTempC": float(np.std(finite)),
        "truthStatus": "observed",
        "limitations": [
            "Land-surface temperature is not near-surface air temperature or personal exposure.",
            "Cloud, shadow, snow, fill, and related QA pixels were excluded using QA_PIXEL bits.",
            "Radiometric saturation and terrain occlusion were excluded using QA_RADSAT.",
            "This is one daytime scene and does not represent a seasonal or citywide average.",
        ],
        "arrayPath": str(array_path),
        "validMaskPath": str(mask_path),
        "arraySha256": hashlib.sha256(array_path.read_bytes()).hexdigest(),
        "validMaskSha256": hashlib.sha256(mask_path.read_bytes()).hexdigest(),
        "outputsPromoted": False,
        "promotionStatus": "candidate_not_promoted",
        "processingApproval": approval,
    }
    metadata_path.write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")
    return metadata


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--inventory", required=True)
    parser.add_argument("--scene-id", required=True)
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--boundary", required=True)
    parser.add_argument("--output-dir", required=True)
    parser.add_argument(
        "--replication-plan",
        action="store_true",
        help="Authorize a distinct scene through the non-promoted temporal replication contract.",
    )
    parser.add_argument("--planetary-computer", action="store_true", help="Sign public Planetary Computer blob assets.")
    args = parser.parse_args()
    repo_root = Path(__file__).resolve().parents[1]
    from core.cities import normalize_city_key
    from core.thermal_processing_inputs import validate_qa_bound_processing_inputs

    city_key = normalize_city_key(args.city_id)
    if args.replication_plan:
        from core.thermal_replication import validate_thermal_replication_plan

        approval_report = validate_thermal_replication_plan(repo_root, args.city_id)
        plan_path = repo_root / "data" / "cities" / city_key / "metadata" / "thermal_replication_plan.json"
        plan = json.loads(plan_path.read_text(encoding="utf-8")) if plan_path.is_file() else {}
        selected_scene = plan.get("selectedCandidate", {}).get("sceneId")
        if approval_report.get("processingEligible") is not True:
            raise SystemExit("Replication processing requires a valid processing_approved replication plan.")
        if selected_scene != args.scene_id:
            raise SystemExit(f"Scene {args.scene_id!r} is not the checksum-approved replication scene {selected_scene!r}.")
        input_contract = validate_qa_bound_processing_inputs(
            repo_root,
            city_key,
            inventory_path=Path(args.inventory),
            boundary_path=Path(args.boundary),
            expected_qa_sha256=str(plan.get("sceneQaReportSha256", "")),
        )
        approval = {
            "plan": str(plan_path.relative_to(repo_root)),
            "planSha256": hashlib.sha256(plan_path.read_bytes()).hexdigest(),
            "validationType": plan.get("validationType"),
            "independentSensor": False,
            "reviewer": plan.get("reviewer"),
            "reviewedAt": plan.get("reviewedAt"),
            "processingInputs": input_contract,
        }
    else:
        from core.thermal_acquisition_plan import validate_thermal_acquisition_plan

        approval_report = validate_thermal_acquisition_plan(repo_root, args.city_id)
        plan_path = repo_root / "data" / "cities" / city_key / "metadata" / "thermal_acquisition_plan.json"
        plan = json.loads(plan_path.read_text(encoding="utf-8")) if plan_path.is_file() else {}
        selected_scene = plan.get("processingReview", {}).get("selectedSceneId")
        if approval_report.get("contractValid") is not True or approval_report.get("status") != "processing_approved":
            raise SystemExit("Thermal candidate processing requires a valid processing_approved city acquisition plan.")
        if selected_scene != args.scene_id:
            raise SystemExit(f"Scene {args.scene_id!r} is not the checksum-approved scene {selected_scene!r}.")
        input_contract = validate_qa_bound_processing_inputs(
            repo_root,
            city_key,
            inventory_path=Path(args.inventory),
            boundary_path=Path(args.boundary),
            expected_qa_sha256=str(plan.get("processingReview", {}).get("sceneQaSha256", "")),
        )
        approval = {
            "plan": str(plan_path.relative_to(repo_root)),
            "planSha256": hashlib.sha256(plan_path.read_bytes()).hexdigest(),
            "sceneQaSha256": plan.get("processingReview", {}).get("sceneQaSha256"),
            "reviewer": plan.get("processingReview", {}).get("reviewer"),
            "reviewedAt": plan.get("processingReview", {}).get("reviewedAt"),
            "processingInputs": input_contract,
        }
    metadata = process_scene(
        Path(args.inventory), args.scene_id, Path(args.boundary), Path(args.output_dir),
        city_key, args.planetary_computer, approval,
    )
    print(json.dumps(metadata, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
