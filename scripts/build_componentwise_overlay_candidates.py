#!/usr/bin/env python3
"""Build non-promoted component-wise thermal and spectral overlay candidates."""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
from affine import Affine
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

from core.graph import build_weighted_grid
from core.pipeline import _cut_boundary_mask, _distance_to_sinks, _sink_nodes
from core.raster import normalize
from core.spectra import lambda2_and_fiedler, sweep_conductance


def _label(mask: np.ndarray):
    from scipy import ndimage

    return ndimage.label(mask, structure=np.ones((3, 3), dtype=int))


def _reduce(values: np.ndarray, max_size: int) -> tuple[np.ndarray, int]:
    factor = max(1, math.ceil(max(values.shape) / max_size))
    if factor == 1:
        return values.astype("float32"), factor
    rows = values.shape[0] // factor
    cols = values.shape[1] // factor
    out = np.full((rows, cols), np.nan, dtype="float32")
    for row in range(rows):
        for col in range(cols):
            block = values[row * factor:(row + 1) * factor, col * factor:(col + 1) * factor]
            if np.isfinite(block).all():
                out[row, col] = float(block.mean())
    return out, factor


def _polygon(transform: Affine, row: int, col: int) -> list[list[float]]:
    points = [transform * (col, row), transform * (col + 1, row), transform * (col + 1, row + 1), transform * (col, row + 1)]
    return [[float(x), float(y)] for x, y in (*points, points[0])]


def _feature(transform: Affine, row: int, col: int, properties: dict[str, object], boundary) -> dict[str, object] | None:
    cell = shape({"type": "Polygon", "coordinates": [_polygon(transform, row, col)]})
    clipped = cell.intersection(boundary)
    if clipped.is_empty:
        return None
    return {"type": "Feature", "geometry": mapping(clipped), "properties": properties}


def build_candidates(metadata_path: Path, boundary_path: Path, output_dir: Path, *, minimum_pixels: int = 1000, max_components: int = 9, max_size: int = 220) -> dict[str, object]:
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    values = np.load(Path(metadata["arrayPath"]), mmap_mode="r")
    labels, count = _label(np.isfinite(values))
    # Use the registered thermal metadata contract for every sensor. The old
    # ECOSTRESS-specific key made this generic builder fail for Landsat even
    # though the processed metadata already carries the authoritative grid
    # transform.
    transform = Affine(*metadata["transform_wgs84"][:6])
    boundary_payload = json.loads(boundary_path.read_text(encoding="utf-8"))
    boundary_features = boundary_payload.get("features", [boundary_payload])
    boundary = unary_union([shape(feature["geometry"]) for feature in boundary_features if feature.get("geometry")])
    output_features: dict[str, list[dict[str, object]]] = {"heatmap": [], "cheeger": [], "cooling": [], "fiedler_partition": []}
    metrics: list[dict[str, object]] = []
    candidates = sorted(((int((labels == label).sum()), label) for label in range(1, count + 1) if int((labels == label).sum()) >= minimum_pixels), reverse=True)[:max_components]
    for source_pixels, source_label in candidates:
        rows, cols = np.where(labels == source_label)
        row0, row1, col0, col1 = rows.min(), rows.max() + 1, cols.min(), cols.max() + 1
        raw_crop = np.asarray(values[row0:row1, col0:col1], dtype="float32").copy()
        raw_crop[labels[row0:row1, col0:col1] != source_label] = np.nan
        reduced_raw, factor = _reduce(raw_crop, max_size)
        reduced, reduced_count = _label(np.isfinite(reduced_raw))
        reduced_transform = Affine(transform.a * factor, transform.b, transform.c + transform.a * col0 + transform.b * row0, transform.d, transform.e * factor, transform.f + transform.d * col0 + transform.e * row0)
        for reduced_label in range(1, reduced_count + 1):
            sub_rows, sub_cols = np.where(reduced == reduced_label)
            if sub_rows.size < 2:
                continue
            sub = reduced_raw[sub_rows.min():sub_rows.max() + 1, sub_cols.min():sub_cols.max() + 1].copy()
            sub_mask = reduced[sub_rows.min():sub_rows.max() + 1, sub_cols.min():sub_cols.max() + 1] == reduced_label
            sub[~sub_mask] = np.nan
            # A one-dimensional reduced fragment cannot support the 2-D
            # gradient used by the shared conductance weighting. Preserve it
            # as a diagnostic omission instead of crashing candidate builds.
            if min(sub.shape) < 2:
                continue
            normalized = normalize(sub)
            graph, _ = build_weighted_grid(normalized, connect8=True)
            if graph.number_of_nodes() < 2:
                continue
            lambda2, fiedler, nodes, degree = lambda2_and_fiedler(graph)
            phi, cheeger_set = sweep_conductance(graph, fiedler, nodes, degree)
            cheeger_mask = _cut_boundary_mask(graph, cheeger_set, sub.shape, dilation=1)
            fiedler_by_node = {node: float(value) for node, value in zip(nodes, fiedler)}
            node_by_rc = {graph.nodes[node]["rc"]: node for node in graph.nodes()}
            sinks = _sink_nodes(graph, None, normalized)
            access = _distance_to_sinks(graph, sinks, sub.shape)
            priority = np.where(cheeger_mask, 0.65 * np.nan_to_num(normalized, nan=0.0) + 0.35 * (1.0 - np.nan_to_num(access, nan=0.0)), 0.0)
            component_id = f"source-{source_label}"
            spectral_id = f"{component_id}-reduced-{reduced_label}"
            cut_edge_count = sum(1 for u, v in graph.edges() if (u in cheeger_set) != (v in cheeger_set))
            metric = {
                "componentId": component_id,
                "spectralComponentId": spectral_id,
                "sourcePixelCount": source_pixels,
                "reducedCellCount": int(np.isfinite(sub).sum()),
                "lambda2": float(lambda2),
                "cheegerConductance": float(phi),
                # Keep the legacy field for downstream readers, but make its
                # meaning explicit: this is the selected Fiedler sweep side,
                # not the number of polygons exported as the cut boundary.
                "fiedlerCutSize": len(cheeger_set),
                "fiedlerSetSize": len(cheeger_set),
                "cheegerCutEdgeCount": int(cut_edge_count),
                "factor": factor,
            }
            metrics.append(metric)
            for row, col in zip(*np.where(np.isfinite(sub))):
                access_score = float(np.clip(np.nan_to_num(access[row, col], nan=0.0) * 100.0, 0.0, 100.0))
                priority_score = float(np.clip(priority[row, col] * 100.0, 0.0, 100.0))
                props = {
                    **metric,
                    "cell_id": f"{spectral_id}-{row}-{col}",
                    "temperatureC": float(sub[row, col]),
                    "lst": float(sub[row, col]),
                    "coolingAccessScore": access_score,
                    "cooling_access_score": access_score,
                    "cooling_access": access_score,
                    "cooling_access_class": "good" if access_score >= 65 else "limited" if access_score >= 35 else "low",
                    "access_class": "good" if access_score >= 65 else "limited" if access_score >= 35 else "low",
                    "cooling_sink_resistance_proxy": 100.0 - access_score,
                    "cheegerPriority": priority_score,
                    "cheeger_priority": priority_score,
                    "cheeger_boundary": bool(cheeger_mask[row, col]),
                    "isCheegerBoundary": bool(cheeger_mask[row, col]),
                    "priority": priority_score,
                    "priority_class": "high" if priority_score >= 70 else "moderate" if priority_score >= 40 else "watch",
                    "truthStatus": "observed_derived_candidate",
                    "component_level": True,
                    "data_scope": "connected_component_only",
                    "citywide": False,
                }
                node = node_by_rc.get((int(row), int(col)))
                fiedler_value = fiedler_by_node.get(node, 0.0)
                fiedler_side = 1 if node in cheeger_set else 0
                props.update({"fiedlerValue": fiedler_value, "fiedlerSide": fiedler_side})
                cell_transform = reduced_transform * Affine.translation(sub_cols.min(), sub_rows.min())
                heat_feature = _feature(
                    cell_transform,
                    row,
                    col,
                    {
                        "overlayType": "observed-thermal-component-candidate",
                        "temperatureC": props["temperatureC"],
                        "componentId": component_id,
                        "spectralComponentId": spectral_id,
                        "truthStatus": "observed",
                        "data_scope": "connected_component_only",
                        "citywide": False,
                    },
                    boundary,
                )
                cooling_feature = _feature(
                    cell_transform,
                    row,
                    col,
                    {
                        "overlayType": "cooling-access-component-candidate",
                        "coolingAccessScore": props["coolingAccessScore"],
                        "cooling_access_class": props["cooling_access_class"],
                        "componentId": component_id,
                        "spectralComponentId": spectral_id,
                        "truthStatus": "derived_candidate",
                        "data_scope": "connected_component_only",
                        "citywide": False,
                    },
                    boundary,
                )
                if heat_feature:
                    output_features["heatmap"].append(heat_feature)
                if cooling_feature:
                    output_features["cooling"].append(cooling_feature)
                partition_feature = _feature(
                    cell_transform,
                    row,
                    col,
                    {
                        "overlayType": "fiedler_partition_candidate",
                        "componentId": component_id,
                        "spectralComponentId": spectral_id,
                        "fiedlerValue": fiedler_value,
                        "fiedlerSide": fiedler_side,
                        "cheegerBoundary": bool(cheeger_mask[row, col]),
                        "fiedlerSetSize": len(cheeger_set),
                        "cheegerCutEdgeCount": int(cut_edge_count),
                        "truthStatus": "derived_candidate",
                        "data_scope": "connected_component_only",
                        "citywide": False,
                    },
                    boundary,
                )
                if partition_feature:
                    output_features["fiedler_partition"].append(partition_feature)
                if cheeger_mask[row, col]:
                    cheeger_feature = _feature(cell_transform, row, col, props, boundary)
                    if cheeger_feature:
                        output_features["cheeger"].append(cheeger_feature)
            metric["cheegerBoundaryCellCount"] = sum(
                1
                for feature in output_features["cheeger"]
                if feature.get("properties", {}).get("spectralComponentId") == spectral_id
            )
    output_dir.mkdir(parents=True, exist_ok=True)
    for name, features in output_features.items():
        path = output_dir / f"{name}_candidate.geojson"
        path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, indent=2) + "\n", encoding="utf-8")
    report = {"schemaVersion": 1, "cityId": metadata["cityId"], "status": "componentwise_candidate_not_promoted", "inputMetadata": str(metadata_path), "minimumSourcePixels": minimum_pixels, "maxComponents": max_components, "maxAnalyzedDimension": max_size, "componentCountInSourceMask": count, "eligibleSourceComponents": len(candidates), "spectralComponents": metrics, "overlayFiles": {name: str(output_dir / f"{name}_candidate.geojson") for name in output_features}, "outputsPromoted": False, "interpretation": "All overlays are component-level candidates. Features carry component IDs and must not be interpreted as a citywide field or ranking."}
    (output_dir / "overlay_candidate_metadata.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--minimum-pixels", type=int, default=1000)
    parser.add_argument("--max-components", type=int, default=9)
    parser.add_argument("--max-size", type=int, default=220)
    args = parser.parse_args()
    report = build_candidates(args.metadata, args.boundary, args.output_dir, minimum_pixels=args.minimum_pixels, max_components=args.max_components, max_size=args.max_size)
    print(json.dumps({"status": report["status"], "spectralComponents": len(report["spectralComponents"]), "outputsPromoted": report["outputsPromoted"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
