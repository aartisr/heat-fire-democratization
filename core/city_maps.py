from __future__ import annotations

import ast
import json
import math
import struct
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np

from .advanced_thermal_math import AnalysisLayer, array_fingerprint, moran_lisa, validate_layer
from .city_experience import artifact_path, resolve_city_experience
from .cities import get_city_profile, normalize_city_key, resolve_boundary_path, validate_boundary_bounds

_THERMAL_CORRIDOR_QUANTILE = 0.85
# Keep the visual sampling budget aligned with the Node map adapter. The
# raster is cropped to the city's boundary before this budget is applied, so
# increasing it improves city detail without scanning or serializing the full
# satellite footprint.
_RENDER_CONTRACT_PATH = Path(__file__).resolve().parents[1] / "data" / "render_contract.json"
try:
    _RENDER_CONTRACT = json.loads(_RENDER_CONTRACT_PATH.read_text(encoding="utf-8"))
except (OSError, ValueError):
    _RENDER_CONTRACT = {}

_MAX_API_OVERLAY_FEATURES = int(_RENDER_CONTRACT.get("maxApiOverlayFeatures", 1_200))
_MAX_THERMAL_DISPLAY_CELLS = int(_RENDER_CONTRACT.get("maxThermalDisplayCells", 1_600))
# LISA is an optional diagnostic, not an authoritative map layer. Keep its
# bounded preview small enough that a base-map request cannot be dominated by
# 99-permutation statistics over a citywide thermal surface.
_MAX_LISA_PREVIEW_FEATURES = 1_200


def _ring_contains_point(lon: float, lat: float, ring: list[tuple[float, float]]) -> bool:
    inside = False
    n = len(ring)
    if n < 3:
        return False
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if ((yi > lat) != (yj > lat)) and (lon < (xj - xi) * (lat - yi) / ((yj - yi) or 1e-18) + xi):
            inside = not inside
        j = i
    return inside


def _boundary_polygons_from_geojson(payload: dict[str, Any] | None) -> list[list[list[tuple[float, float]]]]:
    polygons: list[list[list[tuple[float, float]]]] = []
    for feature in _feature_collection(payload):
        geom = feature.get("geometry")
        if not isinstance(geom, dict):
            continue
        gtype = geom.get("type")
        coords = geom.get("coordinates")
        if gtype == "Polygon" and isinstance(coords, list):
            polygons.append([[(float(pt[0]), float(pt[1])) for pt in ring] for ring in coords if isinstance(ring, list)])
        elif gtype == "MultiPolygon" and isinstance(coords, list):
            for poly in coords:
                if isinstance(poly, list):
                    polygons.append([[(float(pt[0]), float(pt[1])) for pt in ring] for ring in poly if isinstance(ring, list)])
    return polygons


def _polygon_bounds(polygons: list[list[list[tuple[float, float]]]]) -> list[tuple[float, float, float, float] | None]:
    bounds: list[tuple[float, float, float, float] | None] = []
    for polygon in polygons:
        points = [point for ring in polygon for point in ring]
        bounds.append((min(x for x, _ in points), min(y for _, y in points), max(x for x, _ in points), max(y for _, y in points)) if points else None)
    return bounds


def _point_in_boundary(
    lon: float,
    lat: float,
    polygons: list[list[list[tuple[float, float]]]],
    polygon_bounds: list[tuple[float, float, float, float] | None] | None = None,
) -> bool:
    if not polygons:
        return True
    for index, poly in enumerate(polygons):
        if not poly:
            continue
        if polygon_bounds is not None and index < len(polygon_bounds):
            box = polygon_bounds[index]
            if box is not None and not (box[0] <= lon <= box[2] and box[1] <= lat <= box[3]):
                continue
        if not _ring_contains_point(lon, lat, poly[0]):
            continue
        if any(_ring_contains_point(lon, lat, hole) for hole in poly[1:]):
            continue
        return True
    return False


def _point(x: float, y: float) -> dict[str, float]:
    return {"x": float(x), "y": float(y)}


def _load_json(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    with path.open() as handle:
        return json.load(handle)


def _with_stable_feature_ids(payload: dict[str, Any] | None, prefix: str) -> dict[str, Any] | None:
    if not payload:
        return None
    cloned = json.loads(json.dumps(payload))
    features = _feature_collection(cloned)
    for index, feature in enumerate(features):
        stable_id = f"{prefix}-{index}"
        feature["id"] = stable_id
        properties = feature.get("properties")
        if not isinstance(properties, dict):
            properties = {}
            feature["properties"] = properties
        properties.setdefault("cell_id", stable_id)
        properties.setdefault("id", stable_id)
    return cloned


def _normalize_spectral_properties(
    payload: dict[str, Any] | None,
    *,
    score_key: str,
    score_class_key: str,
    canonical_score_key: str,
    canonical_class_key: str,
    invert_score: bool = False,
) -> dict[str, Any] | None:
    if not payload:
        return None
    cloned = json.loads(json.dumps(payload))
    for feature in _feature_collection(cloned):
        properties = feature.get("properties")
        if not isinstance(properties, dict):
            properties = {}
            feature["properties"] = properties
        raw_score = properties.get(score_key)
        if canonical_score_key not in properties and isinstance(raw_score, (int, float)):
            properties[canonical_score_key] = 100.0 - float(raw_score) if invert_score else float(raw_score)
        raw_class = properties.get(score_class_key)
        if canonical_class_key not in properties and isinstance(raw_class, str):
            properties[canonical_class_key] = _canonical_severity_label(raw_class, invert_score=invert_score)
        canonical_class = properties.get(canonical_class_key)
        if isinstance(canonical_class, str):
            properties["severity_bucket"] = canonical_class.strip().lower()
    return cloned


def _canonical_severity_label(raw_class: str, *, invert_score: bool = False) -> str:
    normalized = raw_class.strip().lower()
    if invert_score:
        if normalized in {"very_low", "very low", "low", "poor"}:
            return "High"
        if normalized in {"moderate", "medium", "fair"}:
            return "Medium"
        return "Low"
    if normalized in {"critical", "very_high", "very high", "high"}:
        return "High"
    if normalized in {"moderate", "medium", "watch"}:
        return "Medium"
    return "Low"


def _score_status(overlays: list[dict[str, Any]]) -> dict[str, Any]:
    """Describe whether an exported numeric field supports within-layer ranking.

    A thresholded export can legitimately contain the same value for every
    included feature. That is a useful flagged condition, but it is not a
    priority scale. Keeping this decision in the API prevents clients from
    turning a uniform sentinel value into false precision.
    """
    values = [float(overlay["score"]) for overlay in overlays if isinstance(overlay.get("score"), (int, float))]
    distinct_count = len({round(value, 6) for value in values})
    if not values:
        return {
            "scoreStatus": "unavailable",
            "distinctScoreCount": 0,
            "detail": "No numeric score is available in this bundled export.",
        }
    if distinct_count < 2:
        return {
            "scoreStatus": "flagged_not_ranked",
            "distinctScoreCount": distinct_count,
            "detail": "All bundled values are identical, so this layer is shown as a flagged condition rather than a within-layer ranking.",
        }
    return {
        "scoreStatus": "ranked",
        "distinctScoreCount": distinct_count,
        "detail": "The bundled values vary and support within-layer ranking. They remain model-derived unless otherwise stated.",
    }


def _public_artifact_path(repo_root: Path, path: Path) -> str:
    """Keep filesystem locations out of public API responses."""
    try:
        return path.relative_to(repo_root).as_posix()
    except ValueError:
        return path.name


def _static_overlay_assets(
    repo_root: Path,
    city_key: str,
    cooling_path: Path,
    bottleneck_path: Path,
    action_readiness_path: Path | None = None,
    graph_cooling_path: Path | None = None,
    fiedler_partition_path: Path | None = None,
    observed_heat_path: Path | None = None,
) -> dict[str, str | None]:
    """Return CDN paths for large GeoJSON overlays copied into the web build.

    The API keeps a bounded preview for fast metadata loads. The browser then
    upgrades the visual layer from a static asset, which avoids Vercel's
    serverless response-body limit while preserving the complete local grid.
    """
    prefix = repo_root / "data" / "cities" / city_key

    def public_url(path: Path) -> str | None:
        try:
            relative = path.resolve().relative_to(prefix.resolve())
        except ValueError:
            return None
        return f"/city-data/{city_key}/{relative.as_posix()}"

    return {
        "coolingAccessUrl": public_url(cooling_path),
        "cheegerUrl": public_url(bottleneck_path),
        # The browser receives these files from web/public/city-data. They
        # intentionally do not need to be present inside the Lambda bundle.
        "fiedlerPartitionUrl": public_url(fiedler_partition_path) if fiedler_partition_path else None,
        "observedHeatUrl": public_url(observed_heat_path) if observed_heat_path else None,
        "actionReadinessUrl": (
            public_url(action_readiness_path)
            if action_readiness_path
            else f"/city-data/{city_key}/overlays/generated/action_readiness.geojson"
            if cooling_path.exists()
            else None
        ),
    }


def _has_action_readiness_contract(payload: dict[str, Any] | None) -> bool:
    features = payload.get("features", []) if isinstance(payload, dict) else []
    return bool(
        isinstance(features, list)
        and features
        and all(
            isinstance(feature, dict)
            and isinstance(feature.get("properties"), dict)
            and isinstance(feature["properties"].get("street_intervention_signal"), (int, float))
            and isinstance(feature["properties"].get("overlayType"), str)
            and "action_readiness" in str(feature["properties"]["overlayType"])
            for feature in features
        )
    )


def _resolve_thermal_metadata_path(repo_root: Path, city_key: str) -> Path | None:
    experience = resolve_city_experience(city_key)
    artifact_id = experience.thermal_metadata_artifact_id
    if artifact_id:
        registered_path = artifact_path(repo_root, artifact_id)
        if registered_path is not None:
            return registered_path
    canonical = repo_root / "data" / "cities" / city_key / "metadata" / "thermal_sources.json"
    if canonical.exists():
        from .thermal_promotion import validate_thermal_promotion
        if validate_thermal_promotion(repo_root, city_key).get("promotionEligible") is True:
            return canonical
    for candidate in (
        repo_root / "data" / "metadata" / f"{city_key}_thermal_sources.json",
        repo_root / "data" / "thermal" / city_key / "metadata.json",
    ):
        if candidate.exists():
            return candidate
    return None


def _resolve_thermal_data_path(repo_root: Path, city_key: str, relative_path: str) -> Path | None:
    candidates = [
        repo_root / relative_path,
        repo_root.parent / f"spectral_urbanism_{city_key}" / relative_path,
    ]
    for candidate in candidates:
        if candidate.exists():
            return candidate
    return None


def _load_thermal_surfaces(
    repo_root: Path,
    city_key: str,
    boundary_payload: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    metadata_path = _resolve_thermal_metadata_path(repo_root, city_key)
    if metadata_path is None:
        return []
    metadata = _load_json(metadata_path)
    if not isinstance(metadata, dict):
        return []

    boundary_polygons = _boundary_polygons_from_geojson(boundary_payload)
    boundary_polygon_bounds = _polygon_bounds(boundary_polygons)
    sources: list[dict[str, Any]] = []
    for source_id, raw_meta in metadata.items():
        if not isinstance(source_id, str) or not isinstance(raw_meta, dict):
            continue
        if raw_meta.get("enabled", True) is False:
            continue
        relative_file = raw_meta.get("displayFile") or raw_meta.get("file")
        if not isinstance(relative_file, str):
            continue
        raw_bounds = raw_meta.get("bounds_wgs84")
        if (
            not isinstance(raw_bounds, list)
            or len(raw_bounds) != 4
            or not all(isinstance(value, (int, float)) and math.isfinite(float(value)) for value in raw_bounds)
            or float(raw_bounds[0]) >= float(raw_bounds[2])
            or float(raw_bounds[1]) >= float(raw_bounds[3])
        ):
            # The broad city envelope is for validation only. Never stretch a
            # raster across it when the raster's own georeferencing is absent.
            continue
        min_lng, min_lat, max_lng, max_lat = (float(value) for value in raw_bounds)
        data_path = _resolve_thermal_data_path(repo_root, city_key, relative_file)
        if data_path is None:
            continue
        try:
            surface = np.load(data_path, mmap_mode="r")
        except (OSError, ValueError):
            surface = _load_npy_matrix(data_path)
        if surface is None:
            continue
        modeled_mask = None
        modeled_mask_path = raw_meta.get("modeledMaskFile") or raw_meta.get("modeledMaskPath")
        if isinstance(modeled_mask_path, str):
            modeled_mask_data_path = _resolve_thermal_data_path(repo_root, city_key, modeled_mask_path)
            if modeled_mask_data_path is not None:
                try:
                    modeled_mask = np.load(modeled_mask_data_path, mmap_mode="r")
                except (OSError, ValueError):
                    modeled_mask = _load_npy_matrix(modeled_mask_data_path)

        if hasattr(surface, "shape"):
            rows, cols = (int(surface.shape[0]), int(surface.shape[1])) if getattr(surface, "ndim", 0) == 2 else (0, 0)
        else:
            rows, cols = (len(surface), len(surface[0]) if surface else 0)
        if rows == 0 or cols == 0:
            continue
        lng_step = (max_lng - min_lng) / cols
        lat_step = (max_lat - min_lat) / rows
        boundary_points = [point for polygon in boundary_polygons for ring in polygon for point in ring]
        if boundary_points:
            boundary_min_lng = min(point[0] for point in boundary_points)
            boundary_max_lng = max(point[0] for point in boundary_points)
            boundary_min_lat = min(point[1] for point in boundary_points)
            boundary_max_lat = max(point[1] for point in boundary_points)
            col_start = max(0, int((boundary_min_lng - min_lng) / lng_step) - 2)
            col_end = min(cols, int((boundary_max_lng - min_lng) / lng_step) + 3)
            row_start = max(0, int((max_lat - boundary_max_lat) / lat_step) - 2)
            row_end = min(rows, int((max_lat - boundary_min_lat) / lat_step) + 3)
        else:
            row_start, row_end, col_start, col_end = 0, rows, 0, cols
        cropped_area = max(1, (row_end - row_start) * (col_end - col_start))
        display_stride = max(1, math.ceil(math.sqrt(cropped_area / _MAX_THERMAL_DISPLAY_CELLS)))

        def sample_cells(stride: int) -> list[tuple[int, int, float, float, float, float, float]]:
            sampled: list[tuple[int, int, float, float, float, float, float]] = []
            for row in range(row_start, row_end, stride):
                top_lat = max_lat - (row * lat_step)
                bottom_lat = max(min_lat, top_lat - (lat_step * stride))
                center_lat = 0.5 * (top_lat + bottom_lat)
                for col in range(col_start, col_end, stride):
                    value = float(surface[row, col] if hasattr(surface, "shape") else surface[row][col])
                    if not math.isfinite(value):
                        continue
                    left_lng = min_lng + (col * lng_step)
                    right_lng = min(max_lng, left_lng + (lng_step * stride))
                    center_lng = 0.5 * (left_lng + right_lng)
                    if boundary_polygons and not _point_in_boundary(center_lng, center_lat, boundary_polygons, boundary_polygon_bounds):
                        continue
                    sampled.append((row, col, value, left_lng, right_lng, bottom_lat, top_lat))
            return sampled

        cells_inside = sample_cells(display_stride)
        minimum_detail_cells = min(1_000, _MAX_THERMAL_DISPLAY_CELLS)
        # Bounding-box area overestimates thin or multipart city geometry. Step
        # down only when the first sample undershoots the useful-detail floor,
        # then cap deterministically so response size remains contractual.
        while len(cells_inside) < minimum_detail_cells and display_stride > 1:
            display_stride -= 1
            cells_inside = sample_cells(display_stride)
        if len(cells_inside) > _MAX_THERMAL_DISPLAY_CELLS:
            source_count = len(cells_inside)
            cells_inside = [cells_inside[(index * source_count) // _MAX_THERMAL_DISPLAY_CELLS] for index in range(_MAX_THERMAL_DISPLAY_CELLS)]

        if not cells_inside:
            continue
        finite = [item[2] for item in cells_inside]
        threshold = float(_quantile(finite, _THERMAL_CORRIDOR_QUANTILE))
        surface_features: list[dict[str, Any]] = []
        corridor_features: list[dict[str, Any]] = []

        for row, col, value, left_lng, right_lng, bottom_lat, top_lat in cells_inside:
            cell_id = f"{source_id}-{row}-{col}"
            geometry = {
                "type": "Polygon",
                "coordinates": [[
                    [left_lng, top_lat],
                    [right_lng, top_lat],
                    [right_lng, bottom_lat],
                    [left_lng, bottom_lat],
                    [left_lng, top_lat],
                ]],
            }
            properties = {
                "cell_id": cell_id,
                "source": source_id,
                "temp_c": value,
                "row": row,
                "col": col,
                "gridRows": rows,
                "gridCols": cols,
                "is_heat_corridor": value >= threshold,
                "truthStatus": str(raw_meta.get("truthStatus", "derived")),
                "citywide": bool(raw_meta.get("citywide", False)),
                "isModeled": bool(modeled_mask is not None and modeled_mask[row, col]),
                "cellTruthStatus": "modeled" if modeled_mask is not None and modeled_mask[row, col] else "observed",
            }
            feature = {
                "type": "Feature",
                "id": cell_id,
                "geometry": geometry,
                "properties": properties,
            }
            surface_features.append(feature)
            if value >= threshold:
                corridor_features.append(feature)

        clipped_bounds = _feature_bounds(surface_features)
        sources.append(
            {
                "id": source_id,
                "label": str(raw_meta.get("source", source_id)),
                "sourceName": str(raw_meta.get("source", source_id)),
                "provider": str(raw_meta.get("provider", "Unknown")),
                "sensor": str(raw_meta.get("sensor", "Unknown")),
                "resolutionM": int(raw_meta.get("resolution_m", 0) or 0),
                "meanTempC": round(_mean(finite), 3),
                "stdTempC": round(_stddev(finite), 3),
                "minTempC": round(float(min(finite)), 3),
                "maxTempC": round(float(max(finite)), 3),
                "thresholdTempC": round(threshold, 3),
                "corridorQuantile": _THERMAL_CORRIDOR_QUANTILE,
                "gridBoundsWgs84": [min_lng, min_lat, max_lng, max_lat],
                "truthStatus": str(raw_meta.get("truthStatus", "derived")),
                "citywide": bool(raw_meta.get("citywide", False)),
                "modeledCellCount": int(raw_meta.get("modeledCellCount", 0) or 0),
                "observedCellCount": int(raw_meta.get("observedCellCount", 0) or 0),
                "validationRmseC": float(raw_meta.get("validation", {}).get("rmseC", 0.0) or 0.0) if isinstance(raw_meta.get("validation"), dict) else None,
                "promotionException": raw_meta.get("promotionException"),
                "limitations": list(raw_meta.get("limitations", [])) if isinstance(raw_meta.get("limitations"), list) else [],
                "filePath": _public_artifact_path(repo_root, data_path),
                "metadataPath": _public_artifact_path(repo_root, metadata_path),
                "bounds": {
                    "minLng": clipped_bounds[0],
                    "minLat": clipped_bounds[1],
                    "maxLng": clipped_bounds[2],
                    "maxLat": clipped_bounds[3],
                },
                "surfaceGeojson": {
                    "type": "FeatureCollection",
                    "features": surface_features,
                },
                "corridorGeojson": {
                    "type": "FeatureCollection",
                    "features": corridor_features,
                },
            }
        )
    return sources


def _build_observed_candidate_thermal_source(
    city_name: str,
    observed_payload: dict[str, Any] | None,
    source_path: str | None,
) -> dict[str, Any] | None:
    """Expose registered observed candidate cells as an auditable corridor source.

    This is a rendering adapter, not a promotion step. Thresholds are computed
    independently inside each declared component so disconnected coverage is
    never stitched into a citywide thermal conclusion.
    """
    features = observed_payload.get("features", []) if isinstance(observed_payload, dict) else []
    if not isinstance(features, list) or not features:
        return None
    groups: dict[str, list[dict[str, Any]]] = {}
    for feature in features:
        if not isinstance(feature, dict):
            continue
        properties = feature.get("properties", {})
        if not isinstance(properties, dict):
            continue
        component = str(properties.get("componentId") or properties.get("spectralComponentId") or "candidate")
        groups.setdefault(component, []).append(feature)

    corridor_features: list[dict[str, Any]] = []
    values: list[float] = []
    for group in groups.values():
        group_values = [
            float(feature.get("properties", {}).get("temperatureC", feature.get("properties", {}).get("temp_c", feature.get("properties", {}).get("lst"))))
            for feature in group
            if isinstance(feature.get("properties", {}), dict)
            and isinstance(feature.get("properties", {}).get("temperatureC", feature.get("properties", {}).get("temp_c", feature.get("properties", {}).get("lst"))), (int, float))
        ]
        if not group_values:
            continue
        values.extend(group_values)
        threshold = float(_quantile(group_values, _THERMAL_CORRIDOR_QUANTILE))
        for feature in group:
            properties = feature.get("properties", {})
            value = properties.get("temperatureC", properties.get("temp_c", properties.get("lst")))
            if isinstance(value, (int, float)) and float(value) >= threshold:
                corridor_features.append({
                    **feature,
                    "properties": {
                        **properties,
                        "is_heat_corridor": True,
                        "corridorQuantile": _THERMAL_CORRIDOR_QUANTILE,
                        "corridorThresholdTempC": round(threshold, 3),
                    },
                })
    if not values:
        return None
    bounds = _feature_bounds(features)
    return {
        "id": "observed-candidate",
        "label": f"{city_name} observed heat candidate",
        "sourceName": f"{city_name} observed heat candidate",
        "provider": "Registered observed candidate GeoJSON",
        "sensor": "Source-defined candidate",
        "resolutionM": 0,
        "gridBoundsWgs84": list(bounds),
        "coverageBounds": {"minLng": bounds[0], "minLat": bounds[1], "maxLng": bounds[2], "maxLat": bounds[3]},
        "meanTempC": round(_mean(values), 3),
        "stdTempC": 0,
        "minTempC": round(float(min(values)), 3),
        "maxTempC": round(float(max(values)), 3),
        "thresholdTempC": round(float(_quantile(values, _THERMAL_CORRIDOR_QUANTILE)), 3),
        "corridorQuantile": _THERMAL_CORRIDOR_QUANTILE,
        "truthStatus": "observed_derived_candidate",
        "filePath": source_path,
        "metadataPath": None,
        "sceneId": None,
        "capturedAt": None,
        "publishedAt": None,
        "adapterKind": "observed-candidate-geojson",
        "granuleConceptId": None,
        "sceneBrowseUrl": None,
        "sceneDataUrl": None,
        "sceneMetadataUrl": None,
        "bounds": {"minLng": bounds[0], "minLat": bounds[1], "maxLng": bounds[2], "maxLat": bounds[3]},
        "surfaceGeojson": observed_payload,
        "corridorGeojson": {"type": "FeatureCollection", "features": corridor_features},
    }


def _spatial_pattern_layers(thermal_sources: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Build bounded, source-linked LISA previews from bundled thermal arrays.

    This is intentionally a derived preview: it has computational validation,
    but is not released as a city-level causal or policy layer. The generic
    layer contract lets a city package replace it with an offline artifact once
    its external validation gate has been met.
    """
    layers: list[dict[str, Any]] = []
    palette = {
        "high-high": "#b91c1c",
        "low-low": "#1d4ed8",
        "high-low": "#f97316",
        "low-high": "#7c3aed",
        "not-significant": "#94a3b8",
        "insufficient": "#cbd5e1",
    }
    for source in thermal_sources:
        features = source.get("surfaceGeojson", {}).get("features", [])
        if not isinstance(features, list) or not features:
            continue
        if len(features) > _MAX_LISA_PREVIEW_FEATURES:
            # LISA uses 99 permutations over a full neighbor graph. It is an
            # optional diagnostic and must not block the authoritative heat,
            # Cheeger, or cooling-access layers for large real-data rasters.
            continue
        rows = max(int(feature.get("properties", {}).get("gridRows", 0) or (int(feature.get("properties", {}).get("row", 0)) + 1)) for feature in features if isinstance(feature, dict))
        cols = max(int(feature.get("properties", {}).get("gridCols", 0) or (int(feature.get("properties", {}).get("col", 0)) + 1)) for feature in features if isinstance(feature, dict))
        values = np.full((rows, cols), np.nan, dtype=float)
        for feature in features:
            properties = feature.get("properties") if isinstance(feature, dict) else None
            if not isinstance(properties, dict):
                continue
            row, col, temp = properties.get("row"), properties.get("col"), properties.get("temp_c")
            if isinstance(row, int) and isinstance(col, int) and isinstance(temp, (int, float)):
                values[row, col] = float(temp)
        try:
            lisa = moran_lisa(values, permutations=99, seed=42)
        except ValueError:
            continue
        derived_features: list[dict[str, Any]] = []
        for feature in features:
            if not isinstance(feature, dict):
                continue
            properties = feature.get("properties")
            if not isinstance(properties, dict):
                continue
            row, col = properties.get("row"), properties.get("col")
            if not isinstance(row, int) or not isinstance(col, int):
                continue
            category = str(lisa["category"][row, col])
            derived_features.append({
                **feature,
                "properties": {
                    **properties,
                    "lisa_category": category,
                    "lisa_local_i": float(lisa["local_i"][row, col]),
                    "lisa_p_adjusted": float(lisa["p_adjusted"][row, col]) if np.isfinite(lisa["p_adjusted"][row, col]) else None,
                },
            })
        layer = AnalysisLayer(
            id=f"lisa-{source['id']}-preview-v1",
            family="spatial_pattern",
            display_label=f"{source['label']} local spatial pattern",
            truth_status="derived",
            validation_status="computationally_verified",
            method_name="local_moran_lisa_fdr",
            method_version="1.0.0",
            source_inputs=(str(source["filePath"]),),
            parameters={"neighborhood": "rook", "permutations": 99, "seed": 42, "alpha": 0.05, "multipleTesting": "benjamini-hochberg"},
            interpretation="A local spatial-pattern diagnostic for the bundled surface-temperature study grid; categories are not causal hotspots or priority ranks.",
            limitations=("Preview uses a single bundled scene.", "Computationally verified only; city publication requires reference comparison.", "Land-surface temperature is not air temperature or personal exposure."),
            quality={"inputFingerprint": array_fingerprint(values), "globalMoranI": float(lisa["global_i"]), "coverageCells": int(np.isfinite(values).sum())},
            visualization={"kind": "categorical", "valueKey": "lisa_category", "palette": palette, "fallbackColor": "#94a3b8"},
        )
        # Preview artifacts are deliberately non-public until a city package
        # supplies reference comparison. Contract validation still ensures the
        # method can never be emitted without provenance and limitations.
        if validate_layer(layer):
            continue
        layers.append({
            **layer.to_dict(),
            "geojson": {"type": "FeatureCollection", "features": derived_features},
            "legend": [{"key": key, "label": key.replace("-", " "), "color": color} for key, color in palette.items()],
        })
    return layers


def _live_thermal_adapter_payload(enabled: bool) -> dict[str, Any]:
    if enabled:
        return {
            "status": "planned",
            "headline": "Live-source adapter path is designed but not yet fetching heat data into this app.",
            "detail": "The app distinguishes registered study artifacts from live ingestion. A future adapter can target NASA, USGS, NOAA, or local station feeds without mislabeling study surfaces as real-time.",
            "providerTargets": [
                "NASA ECOSTRESS",
                "USGS Landsat",
                "NOAA station or forecast feeds",
            ],
            "lastUpdated": None,
        }
    return {
        "status": "unavailable",
        "headline": "No live-source thermal adapter is configured for this city yet.",
        "detail": "This city currently uses bundled study layers only. Live ingestion has not been connected.",
        "providerTargets": [],
        "lastUpdated": None,
    }


def _mean(values: list[float]) -> float:
    return sum(values) / len(values) if values else 0.0


def _stddev(values: list[float]) -> float:
    if not values:
        return 0.0
    mean_value = _mean(values)
    variance = sum((value - mean_value) ** 2 for value in values) / len(values)
    return math.sqrt(variance)


def _quantile(values: list[float], q: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    if len(ordered) == 1:
        return ordered[0]
    position = (len(ordered) - 1) * q
    lower = int(math.floor(position))
    upper = int(math.ceil(position))
    if lower == upper:
        return ordered[lower]
    weight = position - lower
    return ordered[lower] * (1 - weight) + ordered[upper] * weight


def _load_npy_matrix(path: Path) -> list[list[float]] | None:
    try:
        with path.open("rb") as handle:
            if handle.read(6) != b"\x93NUMPY":
                return None
            major = handle.read(1)
            minor = handle.read(1)
            if not major or not minor:
                return None
            version = (major[0], minor[0])
            if version == (1, 0):
                header_len = struct.unpack("<H", handle.read(2))[0]
            else:
                header_len = struct.unpack("<I", handle.read(4))[0]
            header = ast.literal_eval(handle.read(header_len).decode("latin1"))
            if not isinstance(header, dict):
                return None
            shape = header.get("shape")
            descr = header.get("descr")
            fortran_order = bool(header.get("fortran_order"))
            if fortran_order or not isinstance(shape, tuple) or len(shape) != 2 or not isinstance(descr, str):
                return None
            rows, cols = int(shape[0]), int(shape[1])
            if descr.endswith("f4"):
                fmt = "<f" if descr[0] in "<|" else ">f"
                item_size = 4
            elif descr.endswith("f8"):
                fmt = "<d" if descr[0] in "<|" else ">d"
                item_size = 8
            else:
                return None
            payload = handle.read(rows * cols * item_size)
            values = struct.unpack(f"{fmt[0]}{rows * cols}{fmt[1]}", payload)
            matrix: list[list[float]] = []
            for row in range(rows):
                start = row * cols
                matrix.append([float(value) for value in values[start:start + cols]])
            return matrix
    except Exception:
        return None


def _feature_collection(payload: dict[str, Any] | None) -> list[dict[str, Any]]:
    if not payload:
        return []
    if payload.get("type") == "FeatureCollection":
        return [feature for feature in payload.get("features", []) if isinstance(feature, dict)]
    if payload.get("type") == "Feature":
        return [payload]
    return []


def _bounded_overlay_items(items: list[dict[str, Any]], limit: int = _MAX_API_OVERLAY_FEATURES) -> list[dict[str, Any]]:
    """Keep API/UI payloads bounded while retaining top scores and spatial coverage."""
    if len(items) <= limit:
        return items
    top_count = min(300, limit // 4)
    top = items[:top_count]
    remainder = items[top_count:]
    slots = max(0, limit - len(top))
    stride = max(1, math.ceil(len(remainder) / slots)) if slots else 1
    sampled = remainder[::stride][:slots]
    return [*top, *sampled]


def _bounded_geojson(payload: dict[str, Any] | None, score_key: str, limit: int = _MAX_API_OVERLAY_FEATURES) -> dict[str, Any] | None:
    if not payload:
        return payload
    features = _feature_collection(payload)
    if len(features) <= limit:
        return payload
    ranked = sorted(features, key=lambda feature: float((feature.get("properties") or {}).get(score_key, 0.0) or 0.0), reverse=True)
    selected = _bounded_overlay_items(ranked, limit)
    return {"type": "FeatureCollection", "features": selected}


def _derive_action_readiness(graph_payload: dict[str, Any] | None, cooling_payload: dict[str, Any] | None) -> dict[str, Any] | None:
    """Build the shared planning surface when a city has not exported one.

    This is city-neutral: it combines normalized observed temperature need with
    the cooling-access constraint on the same graph cells. It is a planning
    signal, not a temperature forecast or intervention guarantee.
    """
    graph_features = _feature_collection(graph_payload)
    cooling_features = _feature_collection(cooling_payload)
    if not graph_features or len(graph_features) != len(cooling_features):
        return None
    temperatures = [
        float((feature.get("properties") or {}).get("temperatureC"))
        for feature in graph_features
        if isinstance((feature.get("properties") or {}).get("temperatureC"), (int, float))
    ]
    if not temperatures:
        return None
    minimum, maximum = min(temperatures), max(temperatures)
    span = maximum - minimum
    derived: list[dict[str, Any]] = []
    for index, (graph_feature, cooling_feature) in enumerate(zip(graph_features, cooling_features, strict=True)):
        geometry = graph_feature.get("geometry")
        graph_properties = graph_feature.get("properties") or {}
        cooling_properties = cooling_feature.get("properties") or {}
        temperature = graph_properties.get("temperatureC")
        access = cooling_properties.get("coolingAccessScore", cooling_properties.get("cooling_access_score"))
        if not isinstance(geometry, dict) or not isinstance(temperature, (int, float)) or not isinstance(access, (int, float)):
            continue
        heat_need = 50.0 if span == 0 else ((float(temperature) - minimum) / span) * 100.0
        signal = max(0.0, min(100.0, 0.6 * heat_need + 0.4 * (100.0 - float(access))))
        derived.append({
            "type": "Feature",
            "id": f"action-readiness-{index}",
            "geometry": geometry,
            "properties": {
                **graph_properties,
                "overlayType": "action_readiness",
                "truthStatus": "derived",
                "street_intervention_signal": round(signal, 2),
                "temperatureC": float(temperature),
                "coolingAccessScore": float(access),
                "derivationMethod": "0.6 normalized temperature need + 0.4 cooling-access constraint",
            },
        })
    return {"type": "FeatureCollection", "features": derived} if derived else None


def _geometry_rings(geometry: dict[str, Any]) -> list[list[tuple[float, float]]]:
    geom_type = geometry.get("type")
    coordinates = geometry.get("coordinates")
    if geom_type == "Polygon" and coordinates:
        return [[(float(x), float(y)) for x, y in ring] for ring in coordinates[:1]]
    if geom_type == "MultiPolygon" and coordinates:
        rings: list[list[tuple[float, float]]] = []
        for polygon in coordinates:
            if polygon:
                rings.append([(float(x), float(y)) for x, y in polygon[0]])
        return rings
    return []


def _geometry_points(geometry: dict[str, Any]) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for ring in _geometry_rings(geometry):
        points.extend(ring)
    return points


def _normalize_points(points: list[tuple[float, float]], bounds: tuple[float, float, float, float]) -> list[dict[str, float]]:
    """Return geographic points for the interactive MapLibre map.

    `CityMapPoint` uses the legacy names ``x`` and ``y``, but this endpoint is
    consumed as longitude and latitude. The former 10–90 screen-space
    normalization was appropriate for an SVG preview only; passing it to
    MapLibre made a selected polygon pan outside the study area.
    """
    del bounds
    geographic_points = []
    for lon, lat in points:
        geographic_points.append(_point(lon, lat))
    return geographic_points


def _feature_bounds(features: list[dict[str, Any]]) -> tuple[float, float, float, float]:
    points: list[tuple[float, float]] = []
    for feature in features:
        geometry = feature.get("geometry")
        if isinstance(geometry, dict):
            points.extend(_geometry_points(geometry))
    if not points:
        return (-71.2, 42.2, -70.9, 42.5)
    xs = [x for x, _ in points]
    ys = [y for _, y in points]
    return (min(xs), min(ys), max(xs), max(ys))


def _merge_bounds(*bounds_sets: tuple[float, float, float, float] | None) -> tuple[float, float, float, float] | None:
    valid = [bounds for bounds in bounds_sets if bounds is not None]
    if not valid:
        return None
    return (
        min(bounds[0] for bounds in valid),
        min(bounds[1] for bounds in valid),
        max(bounds[2] for bounds in valid),
        max(bounds[3] for bounds in valid),
    )


def _bounds_polygon(bounds: tuple[float, float, float, float]) -> dict[str, Any]:
    min_lng, min_lat, max_lng, max_lat = bounds
    return {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "id": "study-area-boundary",
                "geometry": {
                    "type": "Polygon",
                    "coordinates": [[
                        [min_lng, max_lat],
                        [max_lng, max_lat],
                        [max_lng, min_lat],
                        [min_lng, min_lat],
                        [min_lng, max_lat],
                    ]],
                },
                "properties": {
                    "label": "Study area boundary",
                },
            }
        ],
    }


def _load_boundary_bundle(path: Path) -> tuple[list[dict[str, float]] | None, tuple[float, float, float, float]]:
    payload = _load_json(path)
    features = _feature_collection(payload)
    if not features:
        return None, (-71.2, 42.2, -70.9, 42.5)
    bounds = _feature_bounds(features)
    points: list[tuple[float, float]] = []
    for feature in features:
        geometry = feature.get("geometry")
        if isinstance(geometry, dict):
            points.extend(_geometry_points(geometry))
    if not points:
        return None, bounds
    return _normalize_points(points, bounds), bounds


def _overlay_features(path: Path, score_key: str, score_label: str, bounds: tuple[float, float, float, float]) -> list[dict[str, Any]]:
    payload = _load_json(path)
    features = _feature_collection(payload)
    if not features:
        return []
    overlays = []
    for index, feature in enumerate(features):
        geometry = feature.get("geometry")
        properties = feature.get("properties", {})
        if not isinstance(geometry, dict) or not isinstance(properties, dict):
            continue
        points = _geometry_points(geometry)
        if not points:
            continue
        score = float(properties.get(score_key, 0.0) or 0.0)
        overlays.append(
            {
                "id": str(feature.get("id", index)),
                "label": f"{score_label} {score:.1f}",
                "score": score,
                "scoreClass": str(properties.get(f"{score_key}_class", "Unknown")),
                "points": _normalize_points(points, bounds),
                "properties": properties,
            }
        )
    overlays.sort(key=lambda item: item["score"], reverse=True)
    return overlays


def _city_map_artifact_version(city_key: str) -> tuple[tuple[str, int, int], ...]:
    """Version the cache from every registered input that can change a map.

    City evidence is promoted by writing manifests and immutable artifacts. A
    cache keyed only by city name can therefore survive a promotion and serve
    a truthful-but-obsolete empty atlas until the process restarts. This cheap
    stat-based version is the runtime half of the city evidence contract: a
    changed registration or referenced artifact always creates a new cache
    entry, while unchanged cities retain the expensive parsed geometry.
    """
    repo_root = Path(__file__).resolve().parents[1]
    city_root = repo_root / "data" / "cities" / city_key
    metadata_root = city_root / "metadata"
    candidates: set[Path] = {
        _RENDER_CONTRACT_PATH,
        metadata_root / "map_layers.json",
        metadata_root / "thermal_sources.json",
    }
    candidates.update(metadata_root.glob("*.json"))

    boundary_path = resolve_boundary_path(city_key, repo_root=repo_root)
    if boundary_path is not None:
        candidates.add(boundary_path)

    experience = resolve_city_experience(city_key)
    bundle = experience.spectral_bundle
    if bundle is not None:
        for artifact_id in (
            bundle.boundary_artifact_id,
            bundle.bottleneck_artifact_id,
            bundle.cooling_artifact_id,
            bundle.action_readiness_artifact_id,
        ):
            if artifact_id:
                resolved = artifact_path(repo_root, artifact_id)
                if resolved is not None:
                    candidates.add(resolved)

    # Metadata is the authoritative registration layer. Include every local
    # referenced file so replacing a raster or overlay without changing its
    # path still invalidates the parsed map.
    def add_references(value: Any) -> None:
        if isinstance(value, dict):
            for nested in value.values():
                add_references(nested)
        elif isinstance(value, list):
            for nested in value:
                add_references(nested)
        elif isinstance(value, str) and value.startswith("data/"):
            candidates.add(repo_root / value)

    for metadata_path in tuple(candidates):
        if metadata_path.suffix.lower() != ".json" or not metadata_path.exists():
            continue
        try:
            add_references(json.loads(metadata_path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            continue

    versions: list[tuple[str, int, int]] = []
    for path in sorted(candidates, key=str):
        try:
            stat = path.stat()
            versions.append((str(path), stat.st_mtime_ns, stat.st_size))
        except OSError:
            versions.append((str(path), 0, 0))
    return tuple(versions)


@lru_cache(maxsize=32)
def _bundled_map_cached(
    city_key: str,
    city_name: str,
    artifact_version: tuple[tuple[str, int, int], ...],
) -> dict[str, Any]:
    del artifact_version
    repo_root = Path(__file__).resolve().parents[1]
    experience = resolve_city_experience(city_key)
    spectral_bundle = experience.spectral_bundle
    if spectral_bundle is None:
        return _generic_map(city_key, city_name)

    manifest = _load_json(repo_root / "data" / "cities" / city_key / "metadata" / "map_layers.json")
    review_only = bool(manifest.get("reviewOnly")) if isinstance(manifest, dict) else False
    release_status = str(manifest.get("releaseStatus", "review-only")) if isinstance(manifest, dict) else "review-only"
    manifest_layers = manifest.get("layers", {}) if isinstance(manifest, dict) else {}
    # Older manifests used a list of layer descriptors. The shared runtime
    # contract is now a keyed object; treat the legacy form as absent here and
    # fall back to the registered experience artifacts.
    if not isinstance(manifest_layers, dict):
        manifest_layers = {}
    manifest_path = lambda key, fallback: (repo_root / str(manifest_layers[key])) if isinstance(manifest_layers.get(key), str) else fallback
    boundary_path = manifest_path("boundary", artifact_path(repo_root, spectral_bundle.boundary_artifact_id)) if isinstance(manifest, dict) else artifact_path(repo_root, spectral_bundle.boundary_artifact_id)
    bottleneck_path = manifest_path("cheeger", artifact_path(repo_root, spectral_bundle.bottleneck_artifact_id)) if isinstance(manifest, dict) else artifact_path(repo_root, spectral_bundle.bottleneck_artifact_id)
    cooling_path = manifest_path("coolingAccess", artifact_path(repo_root, spectral_bundle.cooling_artifact_id)) if isinstance(manifest, dict) else artifact_path(repo_root, spectral_bundle.cooling_artifact_id)
    # The manifest is authoritative for registered layer geometry. Do not
    # silently resurrect a legacy artifact from the experience registry when a
    # city manifest intentionally promotes a derived graph-cell surface.
    action_readiness_path = (
        manifest_path("actionReadiness", None)
        if isinstance(manifest, dict) and isinstance(manifest_layers.get("actionReadiness"), str)
        else artifact_path(repo_root, spectral_bundle.action_readiness_artifact_id)
        if not isinstance(manifest, dict) and spectral_bundle.action_readiness_artifact_id
        else None
    )
    graph_cooling_path = manifest_path("graphCoolingAccess", None) if isinstance(manifest, dict) and isinstance(manifest_layers.get("graphCoolingAccess"), str) else None
    fiedler_partition_path = manifest_path("fiedlerPartition", None) if isinstance(manifest, dict) and isinstance(manifest_layers.get("fiedlerPartition"), str) else None
    fiedler_partition_payload = _load_json(fiedler_partition_path) if fiedler_partition_path else None
    if boundary_path is None or bottleneck_path is None or cooling_path is None:
        return _generic_map(city_key, city_name)

    raw_boundary_payload = _load_json(boundary_path)
    if raw_boundary_payload:
        validate_boundary_bounds(city_key, raw_boundary_payload)
    boundary_payload = _with_stable_feature_ids(raw_boundary_payload, "boundary")
    bottleneck_payload = _with_stable_feature_ids(
        _normalize_spectral_properties(
            _load_json(bottleneck_path),
            score_key=spectral_bundle.bottleneck_score_key,
            score_class_key=spectral_bundle.bottleneck_score_class_key,
            canonical_score_key="priority",
            canonical_class_key="priority_class",
        ),
        "heat",
    )
    cooling_payload = _with_stable_feature_ids(
        _normalize_spectral_properties(
            _load_json(cooling_path),
            score_key=spectral_bundle.cooling_score_key,
            score_class_key=spectral_bundle.cooling_score_class_key,
            canonical_score_key="cooling_access",
            canonical_class_key="access_class",
            invert_score=True,
        ),
        "cooling",
    )
    explicit_action_readiness_payload = _with_stable_feature_ids(_load_json(action_readiness_path) if action_readiness_path else None, "action-readiness")
    action_readiness_path = action_readiness_path if _has_action_readiness_contract(explicit_action_readiness_payload) else None
    action_readiness_payload = explicit_action_readiness_payload if action_readiness_path else None
    if action_readiness_payload is None and cooling_payload:
        graph_payload = _load_json(graph_cooling_path) if graph_cooling_path and graph_cooling_path.exists() else cooling_payload
        graph_features = graph_payload.get("features", []) if isinstance(graph_payload, dict) else []
        cooling_features = cooling_payload.get("features", []) if isinstance(cooling_payload, dict) else []
        # If the legacy graph and promoted cooling surface are not aligned,
        # derive from the promoted cooling surface itself when it carries the
        # required temperature/access fields. Never paint an unrelated legacy
        # grid as action readiness.
        aligned_graph_payload = graph_payload if len(graph_features) == len(cooling_features) else cooling_payload
        action_readiness_payload = _derive_action_readiness(aligned_graph_payload, cooling_payload)
    boundary, boundary_bounds = _load_boundary_bundle(boundary_path)
    if boundary is None:
        return _generic_map(city_key, city_name)

    heat_overlays = []
    for index, feature in enumerate(_feature_collection(bottleneck_payload)):
        geometry = feature.get("geometry")
        properties = feature.get("properties", {})
        if not isinstance(geometry, dict) or not isinstance(properties, dict):
            continue
        points = _geometry_points(geometry)
        if not points:
            continue
        score = float(properties.get("priority", properties.get(spectral_bundle.bottleneck_score_key, 0.0)) or 0.0)
        heat_overlays.append(
            {
                "id": str(feature.get("id", f"heat-{index}")),
                "label": f"Priority {score:.1f}",
                "score": score,
                "scoreClass": str(properties.get("priority_class", properties.get(spectral_bundle.bottleneck_score_class_key, "Unknown"))),
                "points": _normalize_points(points, boundary_bounds),
                "properties": properties,
            }
        )
    heat_overlays.sort(key=lambda item: item["score"], reverse=True)

    access_overlays = []
    for index, feature in enumerate(_feature_collection(cooling_payload)):
        geometry = feature.get("geometry")
        properties = feature.get("properties", {})
        if not isinstance(geometry, dict) or not isinstance(properties, dict):
            continue
        points = _geometry_points(geometry)
        if not points:
            continue
        score = float(properties.get("cooling_access", properties.get(spectral_bundle.cooling_score_key, 0.0)) or 0.0)
        access_overlays.append(
            {
                "id": str(feature.get("id", f"cooling-{index}")),
                "label": f"Cooling-access constraint {score:.1f}",
                "score": score,
                "scoreClass": str(properties.get("access_class", properties.get(spectral_bundle.cooling_score_class_key, "Unknown"))),
                "points": _normalize_points(points, boundary_bounds),
                "properties": properties,
            }
        )
    access_overlays.sort(key=lambda item: item["score"], reverse=True)

    top_heat = heat_overlays[:3]
    heat_score_status = _score_status(heat_overlays)
    cooling_score_status = _score_status(access_overlays)
    if cooling_score_status["scoreStatus"] != "ranked":
        for overlay in access_overlays:
            overlay["label"] = "Low-access condition"
    thermal_sources = _load_thermal_surfaces(repo_root, city_key, boundary_payload=boundary_payload)
    advanced_layers = _spatial_pattern_layers(thermal_sources)
    heat_bounds = _feature_bounds(_feature_collection(bottleneck_payload)) if bottleneck_payload else None
    cooling_bounds = _feature_bounds(_feature_collection(cooling_payload)) if cooling_payload else None
    thermal_bounds = _merge_bounds(*[
        (
            float(source["bounds"]["minLng"]),
            float(source["bounds"]["minLat"]),
            float(source["bounds"]["maxLng"]),
            float(source["bounds"]["maxLat"]),
        )
        for source in thermal_sources
    ]) if thermal_sources else None
    display_bounds = _merge_bounds(boundary_bounds, heat_bounds, cooling_bounds, thermal_bounds) or boundary_bounds
    narrative = (
        f"{city_name}'s review-only package has {len(heat_overlays)} bottleneck candidates, "
        f"{len(access_overlays)} cooling-access candidates, and "
        f"{len(thermal_sources)} thermal source surfaces available for study."
        if review_only
        else f"{city_name}'s bundled analysis has {len(heat_overlays)} bottleneck cells, "
        f"{len(access_overlays)} cooling-access cells, and "
        f"{len(thermal_sources)} full thermal source surfaces available for study."
    )

    display_heat_overlays = _bounded_overlay_items(heat_overlays)
    display_access_overlays = _bounded_overlay_items(access_overlays)
    display_bottleneck_payload = _bounded_geojson(bottleneck_payload, "priority")
    display_cooling_payload = _bounded_geojson(cooling_payload, "cooling_access")
    return {
        "cityId": city_key,
        "cityName": city_name,
        "viewBox": {"width": 100, "height": 100},
        "boundary": boundary,
        "heatZones": display_heat_overlays,
        "accessZones": display_access_overlays,
        "fullHeatZoneCount": len(heat_overlays),
        "fullAccessZoneCount": len(access_overlays),
        "fullFiedlerPartitionCount": len(_feature_collection(fiedler_partition_payload)) if fiedler_partition_payload else 0,
        "displayFeatureLimit": _MAX_API_OVERLAY_FEATURES,
        "legend": [
            {"label": "Cheeger priority", "color": "#b91c1c", "description": "Actual bottleneck polygons exported by the spectral pipeline."},
            {"label": "Cooling-access constraint", "color": "#0ea5e9", "description": "A derived, relative constraint surface: higher values mean lower modeled access to inferred cooling sinks."},
            {"label": "Municipal boundary", "color": "#0f172a", "description": f"{city_name} boundary from the workspace GeoJSON file."},
        ],
        "highlights": [
            {
                "title": "Top bottleneck",
                "value": top_heat[0]["score"] if top_heat else 0.0,
                "description": top_heat[0]["properties"].get("priority_class", "Unknown") if top_heat else "No bottleneck features found.",
            },
            {
                "title": "Low-access zones flagged" if cooling_score_status["scoreStatus"] != "ranked" else "Top low-access zone",
                "value": len(access_overlays) if cooling_score_status["scoreStatus"] != "ranked" else (access_overlays[0]["score"] if access_overlays else 0.0),
                "valueLabel": "zones" if cooling_score_status["scoreStatus"] != "ranked" else "score",
                "description": cooling_score_status["detail"] if cooling_score_status["scoreStatus"] != "ranked" else (access_overlays[0]["properties"].get("access_class", "Unknown") if access_overlays else "No access features found."),
            },
        ],
        "artifactPaths": [
            _public_artifact_path(repo_root, boundary_path),
            _public_artifact_path(repo_root, bottleneck_path),
            _public_artifact_path(repo_root, cooling_path),
            *([_public_artifact_path(repo_root, action_readiness_path)] if action_readiness_path else []),
            *[source["filePath"] for source in thermal_sources],
        ],
        "bounds": {
            "minLng": display_bounds[0],
            "minLat": display_bounds[1],
            "maxLng": display_bounds[2],
            "maxLat": display_bounds[3],
        },
        "studyAreaGeojson": boundary_payload if boundary_payload is not None else _bounds_polygon(display_bounds),
        "boundaryGeojson": boundary_payload,
        "heatGeojson": display_bottleneck_payload,
        "accessGeojson": display_cooling_payload,
        "overlayAssets": _static_overlay_assets(repo_root, city_key, cooling_path, bottleneck_path, action_readiness_path, graph_cooling_path, fiedler_partition_path),
        "fiedlerPartitionGeojson": _bounded_geojson(fiedler_partition_payload, "fiedlerSide") if fiedler_partition_payload else None,
        "actionReadinessGeojson": _bounded_geojson(action_readiness_payload, "street_intervention_signal") if action_readiness_payload else None,
        "thermalSources": thermal_sources,
        "advancedLayers": advanced_layers,
        "liveThermalAdapter": _live_thermal_adapter_payload(enabled=bool(thermal_sources)),
        "truthMode": {
            "headline": f"This {city_name} evidence package passed automated geometry, field, alignment, and scope checks and is ready for coverage-constrained investigation." if review_only else (f"This map combines {city_name} geometry and registered study layers with documented coverage-constrained and graph-scope limitations." if any(source.get("promotionException") for source in thermal_sources) else f"This map combines {city_name} geometry, registered overlay exports, and any registered thermal study surfaces available in the workspace."),
            "interpretationStatus": "derived_candidate" if review_only else "derived",
            "methodology": "Boundary geometry and overlays are read from the registered city package. Registered thermal study arrays are expanded into grid-cell surfaces for map rendering.",
            "caution": f"The package is {release_status}; validated candidates support investigation within their verified coverage and component scope, but are not yet a citywide ranking, approved project site, or impact forecast." if review_only else ("The citywide thermal surface combines observed cells with explicitly marked modeled gap cells. Modeled values are spatial estimates, not observations; graph metrics remain component-wise." if any(source.get("truthStatus") == "observed_plus_modeled" for source in thermal_sources) else ("This promoted package preserves its measured coverage boundary and keeps graph metrics component-wise; unavailable cells are not filled or presented as observations." if any(source.get("promotionException") for source in thermal_sources) else "Thermal surfaces are source-backed study artifacts, not live streaming feeds or minute-by-minute telemetry.")),
            "notes": [
                f"Observed geography: OpenStreetMap basemap and {city_name} boundary geometry.",
                "Derived overlays: Cheeger bottlenecks and the full cooling-access constraint surface exported by the pipeline.",
                *(["Candidate layers are component-scoped; missing pixels were not bridged or filled."] if review_only else []),
                "Thermal study surfaces are loaded only when the city package registers metadata and source matrices.",
                *( ["Modeled thermal cells are marked per cell and outlined in the map; observed cells remain separately identified.", "Modeled cells are a replaceable gap treatment: equivalent QA-valid observations can replace them, reducing the modeled count to zero. Efficacy is reported through held-out error and unchanged observed cells."] if any(source.get("truthStatus") == "observed_plus_modeled" for source in thermal_sources) else [] ),
                "Not yet shown here: direct live NASA or USGS fetching, run-level uncertainty rasters, and a full execution workbench.",
            ],
        },
        "layerProvenance": [
            {
                "id": "boundary",
                "label": f"{city_name} municipal boundary",
                "truthStatus": "observed",
                "sourceType": "workspace_geojson",
                "filePath": _public_artifact_path(repo_root, boundary_path),
                "method": "Loaded directly from the repository boundary GeoJSON and drawn on the map without simplification beyond browser rendering.",
                "primaryFields": [],
                "limitations": [
                    "This shows geometry only; it does not by itself encode heat or mitigation performance.",
                ],
            },
            {
                "id": "heat-bottleneck",
                "label": "Cheeger bottleneck overlay",
                "truthStatus": "derived",
                "sourceType": "spectral_pipeline_geojson",
                "filePath": _public_artifact_path(repo_root, bottleneck_path),
                "method": "Loaded from bundled spectral pipeline output and colored by the exported priority field.",
                "primaryFields": ["priority", "priority_class", "fiedlerSetSize", "cheegerCutEdgeCount", "cheegerBoundaryCellCount"],
                **heat_score_status,
                "limitations": [
                    "Priority values are model-derived, not direct field observations.",
                    "The rendered geometry is the Cheeger boundary-cell seam; the Fiedler sweep side and cut-edge diagnostics remain in feature properties.",
                ],
            },
            {
                "id": "cooling-access",
                "label": "Cooling-access constraint surface",
                "truthStatus": "derived",
                "sourceType": "spectral_pipeline_geojson",
                "filePath": _public_artifact_path(repo_root, cooling_path),
                "method": "Loaded from the full bundled cooling-access surface and colored by inverse modeled access to inferred cooling sinks.",
                "primaryFields": ["cooling_access", "access_class"],
                **cooling_score_status,
                "limitations": [
                    "Cooling-access values are model-derived planning indicators, not direct sensor observations.",
                    cooling_score_status["detail"],
                    "The current interface does not yet expose the full cooling-resistance diagnostic stack from the research repo.",
                ],
            },
            *([{
                "id": "action-readiness",
                "label": "Action-readiness areas",
                "truthStatus": "derived",
                "sourceType": "registered_planning_overlay",
                "filePath": _public_artifact_path(repo_root, action_readiness_path),
                "method": "Loaded from a separately registered planning artifact so action geography remains stable when spectral overlays are regenerated.",
                "primaryFields": ["street_intervention_signal", "temperatureC", "cooling_access"],
                "limitations": [
                    "Investigation signal, not an approved project site or intervention impact forecast.",
                    "Requires local ownership, feasibility, and community review before action.",
                ],
            }] if action_readiness_path else []),
            *[
                {
                    "id": f"thermal-{source['id']}",
                    "label": source["sourceName"],
                    "truthStatus": source["truthStatus"],
                    "sourceType": "registered_thermal_surface",
                    "filePath": source["filePath"],
                    "method": f"Loaded from the registered {source['provider']} {source['sensor']} surface and masked strictly to municipal boundary polygons.",
                    "primaryFields": ["temp_c", "isModeled", "cellTruthStatus", "row", "col"],
                    "limitations": source.get("limitations", []) + ([source["promotionException"]] if source.get("promotionException") else []),
                }
                for source in thermal_sources
            ],
            *[
                {
                    "id": layer["id"],
                    "label": layer["display_label"],
                    "truthStatus": layer["truth_status"],
                    "sourceType": "advanced_analysis_manifest",
                    "filePath": layer["artifact_path"],
                    "method": f"{layer['method_name']} v{layer['method_version']} ({layer['validation_status']}).",
                    "primaryFields": ["lisa_category", "lisa_local_i", "lisa_p_adjusted"],
                    "limitations": layer["limitations"],
                }
                for layer in advanced_layers
            ],
        ],
        "narrative": narrative,
    }


@lru_cache(maxsize=32)
def _registered_evidence_map_cached(
    city_key: str,
    city_name: str,
    artifact_version: tuple[tuple[str, int, int], ...],
) -> dict[str, Any] | None:
    """Render registered observed evidence before a city has a spectral triad."""
    del artifact_version
    repo_root = Path(__file__).resolve().parents[1]
    boundary_path = resolve_boundary_path(city_key, repo_root=repo_root)
    if boundary_path is None:
        return None
    boundary_payload = _load_json(boundary_path)
    if not boundary_payload:
        return None
    validate_boundary_bounds(city_key, boundary_payload)
    boundary, boundary_bounds = _load_boundary_bundle(boundary_path)
    if boundary is None:
        return None
    thermal_sources = _load_thermal_surfaces(repo_root, city_key, boundary_payload=boundary_payload)
    has_thermal = bool(thermal_sources)
    thermal_bounds = _merge_bounds(*[
        (
            float(source["bounds"]["minLng"]),
            float(source["bounds"]["minLat"]),
            float(source["bounds"]["maxLng"]),
            float(source["bounds"]["maxLat"]),
        )
        for source in thermal_sources
    ]) or boundary_bounds
    candidate_root = repo_root / "data" / "cities" / city_key / "overlays"
    candidate_dir = None
    release_manifest = _load_json(repo_root / "data" / "cities" / city_key / "metadata" / "map_layers.json")
    # Staging folders are not runtime registration. Candidate overlays become
    # visible only through an explicit review-only manifest; a thermal-only
    # release must never expose the next unfinished analysis slice by filename.
    if isinstance(release_manifest, dict) and release_manifest.get("reviewOnly") is True:
        for metadata_path in sorted(candidate_root.glob("*/overlay_candidate_metadata.json")):
            metadata = _load_json(metadata_path)
            if isinstance(metadata, dict) and metadata.get("status") == "componentwise_candidate_not_promoted" and metadata.get("outputsPromoted") is False:
                candidate_dir = metadata_path.parent
                break
    if candidate_dir is None:
        candidate_dir = candidate_root / "__no_candidate__"
    candidate_cheeger_path = candidate_dir / "cheeger_candidate.geojson"
    candidate_cooling_path = candidate_dir / "cooling_candidate.geojson"
    candidate_action_path = candidate_dir / "action_readiness_candidate.geojson"
    candidate_fiedler_path = candidate_dir / "fiedler_partition_candidate.geojson"
    candidate_heat_path = candidate_dir / "heatmap_candidate.geojson"
    candidate_layers_available = all(path.exists() for path in (candidate_heat_path, candidate_cheeger_path, candidate_cooling_path, candidate_action_path, candidate_fiedler_path))
    candidate_cheeger = _normalize_spectral_properties(_load_json(candidate_cheeger_path), score_key="priority", score_class_key="priority_class", canonical_score_key="priority", canonical_class_key="priority_class") if candidate_layers_available else None
    candidate_cooling = _normalize_spectral_properties(_load_json(candidate_cooling_path), score_key="coolingAccessScore", score_class_key="cooling_access_class", canonical_score_key="cooling_access", canonical_class_key="access_class", invert_score=False) if candidate_layers_available else None
    candidate_action = _load_json(candidate_action_path) if candidate_layers_available else None
    candidate_fiedler = _load_json(candidate_fiedler_path) if candidate_layers_available else None
    candidate_observed_heat = _with_stable_feature_ids(_load_json(candidate_heat_path), "observed-heat") if candidate_layers_available else None
    promoted_thermal_sources = bool(thermal_sources)
    if not promoted_thermal_sources and candidate_observed_heat:
        candidate_source = _build_observed_candidate_thermal_source(
            city_name,
            candidate_observed_heat,
            _public_artifact_path(repo_root, candidate_heat_path),
        )
        if candidate_source:
            thermal_sources.append(candidate_source)
    candidate_heat_overlays = _overlay_features(candidate_cheeger_path, "priority", "Candidate priority", boundary_bounds) if candidate_layers_available else []
    candidate_access_overlays = _overlay_features(candidate_cooling_path, "coolingAccessScore", "Candidate cooling access", boundary_bounds) if candidate_layers_available else []
    payload = {
        "cityId": city_key,
        "cityName": city_name,
        "viewBox": {"width": 100, "height": 100},
        "boundary": boundary,
        "heatZones": [],
        "accessZones": [],
        "legend": ([
            {"label": "Observed land-surface temperature", "color": "#f97316", "description": "QA-masked satellite surface-temperature cells; not air temperature."},
        ] if has_thermal else []) + [
            {"label": "Municipal boundary", "color": "#0f172a", "description": f"{city_name} boundary from the registered city artifact."},
        ],
        "highlights": [],
        "artifactPaths": [_public_artifact_path(repo_root, boundary_path), *[source["filePath"] for source in thermal_sources]],
        "bounds": {"minLng": thermal_bounds[0], "minLat": thermal_bounds[1], "maxLng": thermal_bounds[2], "maxLat": thermal_bounds[3]},
        "studyAreaGeojson": boundary_payload,
        "boundaryGeojson": boundary_payload,
        "heatGeojson": None,
        "accessGeojson": None,
        "actionReadinessGeojson": None,
        "thermalSources": thermal_sources,
        "advancedLayers": [],
        "liveThermalAdapter": _live_thermal_adapter_payload(enabled=promoted_thermal_sources),
        "truthMode": {
            "headline": f"{city_name} has a registered municipal boundary; local thermal and spectral evidence is not yet available." if not has_thermal else f"{city_name} has registered observed thermal evidence and boundary geometry; spectral planning layers are not yet released.",
            "interpretationStatus": "observed" if has_thermal else "illustrative",
            "methodology": "Displays the registered municipal boundary only. No heat, Cheeger, cooling-access, or action-readiness result is inferred from geometry alone." if not has_thermal else "Displays the registered QA-masked thermal surface clipped to the municipal boundary. No Cheeger or cooling-access score is inferred from temperature alone.",
            "caution": "The boundary defines geographic scope only; it is not a heat finding, exposure estimate, or intervention recommendation." if not has_thermal else "Land-surface temperature is not near-surface air temperature or personal exposure. Spectral overlays remain unavailable until the graph contract passes review.",
            "notes": ["This is an evidence-only view.", "No Boston geometry, score, or spectral result is substituted."],
        },
        "layerProvenance": [
            {
                "id": f"{city_key}-boundary",
                "label": f"{city_name} municipal boundary",
                "truthStatus": "observed",
                "sourceType": "geojson",
                "filePath": _public_artifact_path(repo_root, boundary_path),
                "method": "Registered municipal boundary geometry.",
                "primaryFields": [],
                "limitations": ["Administrative geometry used for clipping and extent framing."],
            },
            *[
                {
                    "id": f"thermal-{source['id']}",
                    "label": str(source["sourceName"]),
                    "truthStatus": str(source["truthStatus"]),
                    "sourceType": "registered_thermal_source",
                    "filePath": source["filePath"],
                    "method": "Loaded from registered georeferenced thermal metadata and clipped to the municipal boundary.",
                    "primaryFields": ["temp_c", "is_heat_corridor", "row", "col"],
                    "limitations": ["Land-surface temperature is not air temperature or personal exposure.", "Single-scene coverage does not represent seasonal or citywide average conditions."],
                }
                for source in thermal_sources
            ],
        ],
        "narrative": f"{city_name} has a registered municipal boundary. Add source-backed thermal and analysis evidence to continue onboarding." if not has_thermal else f"{city_name} has an observed thermal surface available for inspection, but no registered spectral triad.",
    }
    if candidate_layers_available:
        payload.update({
            "heatZones": _bounded_overlay_items(candidate_heat_overlays),
            "accessZones": _bounded_overlay_items(candidate_access_overlays),
            "fullHeatZoneCount": len(candidate_heat_overlays),
            "fullAccessZoneCount": len(candidate_access_overlays),
            "displayFeatureLimit": _MAX_API_OVERLAY_FEATURES,
            "heatGeojson": _bounded_geojson(candidate_cheeger, "priority"),
            "observedHeatGeojson": _bounded_geojson(candidate_observed_heat, "temperatureC"),
            "accessGeojson": _bounded_geojson(candidate_cooling, "cooling_access"),
            "actionReadinessGeojson": _bounded_geojson(candidate_action, "street_intervention_signal"),
            "fiedlerPartitionGeojson": _bounded_geojson(_with_stable_feature_ids(candidate_fiedler, "candidate-fiedler"), "fiedlerSide"),
            "overlayAssets": _static_overlay_assets(
                repo_root,
                city_key,
                candidate_cooling_path,
                candidate_cheeger_path,
                candidate_action_path,
                observed_heat_path=candidate_heat_path,
            ),
            "artifactPaths": [
                _public_artifact_path(repo_root, boundary_path),
                *[source["filePath"] for source in thermal_sources],
                _public_artifact_path(repo_root, candidate_cheeger_path),
                _public_artifact_path(repo_root, candidate_cooling_path),
                _public_artifact_path(repo_root, candidate_action_path),
            ],
            "truthMode": {
                "headline": f"{city_name} displays technically validated, coverage-constrained thermal and derived candidate layers.",
                "interpretationStatus": "derived_candidate",
                "methodology": "Thermal evidence is paired with component-wise Cheeger, cooling-access, and deterministic action-readiness candidates.",
                "caution": "These candidates passed automated scope checks and support investigation within verified coverage. They are not yet citywide rankings, approved projects, impact forecasts, or production overlays; local/domain review and sensitivity testing remain required.",
                "notes": ["Candidate layers are boundary-clipped and component-scoped.", "No missing pixels were bridged or filled to create connectivity."],
            },
            "narrative": f"{city_name} has technically validated thermal evidence plus coverage-constrained component-wise spectral and action-readiness candidates ready for scoped investigation.",
        })
    return payload


def _generic_map(city_key: str, city_name: str) -> dict[str, Any]:
    return {
        "cityId": city_key,
        "cityName": city_name,
        "viewBox": {"width": 100, "height": 100},
        "boundary": [_point(18, 18), _point(82, 18), _point(84, 82), _point(16, 82)],
        "heatZones": [],
        "accessZones": [],
        "legend": [
            {"label": "No local analysis", "color": "#64748b", "description": "This city has not yet been backed by a local GeoJSON export."},
        ],
        "highlights": [],
        "artifactPaths": [],
        "bounds": None,
        "studyAreaGeojson": None,
        "boundaryGeojson": None,
        "heatGeojson": None,
        "observedHeatGeojson": None,
        "accessGeojson": None,
        "actionReadinessGeojson": None,
        "thermalSources": [],
        "advancedLayers": [],
        "liveThermalAdapter": _live_thermal_adapter_payload(enabled=False),
        "truthMode": {
            "headline": "This city does not yet have a real bundled local map package in the repository.",
            "interpretationStatus": "illustrative",
            "methodology": "The app can still show a placeholder map state and onboarding workflow, but no local analysis bundle is attached.",
            "caution": "Do not interpret the generic map state as real local analysis.",
            "notes": [
                "Observed local geometry has not yet been bundled here.",
                "Any planning workflow for this city remains upload-first until real local files are registered.",
            ],
        },
        "layerProvenance": [
            {
                "id": "no-local-analysis",
                "label": "No bundled city layers",
                "truthStatus": "illustrative",
                "sourceType": "ui_placeholder",
                "filePath": None,
                "method": "Placeholder only.",
                "primaryFields": [],
                "limitations": [
                    "No local boundary or derived overlay bundle is available for this city in the repository.",
                ],
            },
        ],
        "narrative": f"{city_name} does not yet have a local GeoJSON analysis bundle in this repo.",
    }


def city_map_payload(city: str | None) -> dict[str, Any]:
    profile = get_city_profile(city)
    key = normalize_city_key(city or profile.key)
    artifact_version = _city_map_artifact_version(key)
    if resolve_city_experience(key).spectral_bundle is not None:
        cached_payload = _bundled_map_cached(profile.key, profile.name, artifact_version)
    else:
        evidence_map = _registered_evidence_map_cached(profile.key, profile.name, artifact_version)
        cached_payload = evidence_map if evidence_map is not None else _generic_map(profile.key, profile.name)
    # Only top-level live-adapter fields and thermalSources are changed below.
    # A full JSON round-trip copied the entire 10+ MB GeoJSON graph for every
    # endpoint that needed map context, serializing concurrent requests on the
    # event loop. Copy the top-level contract and the modified source records;
    # large immutable geometry collections can safely remain shared.
    payload = dict(cached_payload)
    # Keep the georeferencing contract stable even when a legacy registered
    # source omitted the explicit grid field. Never infer a grid from the
    # broad city validation envelope; only the source's own bounds qualify.
    normalized_sources = []
    registered_metadata_path = _resolve_thermal_metadata_path(Path(__file__).resolve().parents[1], key)
    registered_metadata = _load_json(registered_metadata_path) if registered_metadata_path else {}
    for source in payload.get("thermalSources", []):
        normalized = dict(source)
        # Legacy sources sometimes used a shortened display ID. The
        # registered city manifest is authoritative for source identity.
        source_id = normalized.get("id")
        if isinstance(registered_metadata, dict) and source_id not in registered_metadata and len(registered_metadata) == 1:
            normalized["id"] = next(iter(registered_metadata))
            canonical_bounds = registered_metadata[normalized["id"]].get("bounds_wgs84")
            if isinstance(canonical_bounds, list) and len(canonical_bounds) == 4:
                normalized["gridBoundsWgs84"] = list(canonical_bounds)
        if "gridBoundsWgs84" not in normalized:
            bounds = normalized.get("bounds")
            if isinstance(bounds, dict) and all(key_name in bounds for key_name in ("minLng", "minLat", "maxLng", "maxLat")):
                normalized["gridBoundsWgs84"] = [bounds["minLng"], bounds["minLat"], bounds["maxLng"], bounds["maxLat"]]
        normalized_sources.append(normalized)
    payload["thermalSources"] = normalized_sources
    return payload
