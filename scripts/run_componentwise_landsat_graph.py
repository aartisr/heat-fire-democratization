#!/usr/bin/env python3
"""Run a conservative, non-promoted component-wise Landsat graph pilot.

QA gaps are never filled. Large components are reduced only when every source
pixel in a block is valid; otherwise the reduced cell remains missing.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import networkx as nx
import numpy as np

from core.graph import build_weighted_grid
from core.raster import normalize
from core.spectra import lambda2_and_fiedler, sweep_conductance


def _components(mask: np.ndarray):
    from scipy import ndimage

    return ndimage.label(mask, structure=np.ones((3, 3), dtype=int))


def _spectral_metrics(values: np.ndarray) -> dict[str, object] | None:
    """Compute metrics for one connected, finite reduced component."""
    # The thermal graph's contrast weights use a 2-D numerical gradient. A
    # one-row or one-column reduced component is a valid diagnostic finding,
    # but it cannot produce that metric without inventing a second dimension.
    if values.ndim != 2 or min(values.shape) < 2:
        return None
    graph, _ = build_weighted_grid(values, connect8=True)
    if graph.number_of_nodes() < 2 or not nx.is_connected(graph):
        return None
    lambda2, fiedler, nodes, degree = lambda2_and_fiedler(graph)
    phi, cut = sweep_conductance(graph, fiedler, nodes, degree)
    return {
        "analyzedShape": list(values.shape),
        "analyzedCellCount": int(np.isfinite(values).sum()),
        "graphNodeCount": graph.number_of_nodes(),
        "graphEdgeCount": graph.number_of_edges(),
        "lambda2": float(lambda2),
        "cheegerConductance": float(phi),
        "fiedlerCutSize": len(cut),
    }


def _conservative_reduce(values: np.ndarray, max_size: int) -> np.ndarray:
    factor = max(1, math.ceil(max(values.shape) / max_size))
    if factor == 1:
        return values
    rows = values.shape[0] // factor
    cols = values.shape[1] // factor
    out = np.full((rows, cols), np.nan, dtype="float32")
    for r in range(rows):
        for c in range(cols):
            block = values[r * factor:(r + 1) * factor, c * factor:(c + 1) * factor]
            if np.isfinite(block).all():
                out[r, c] = float(block.mean())
    return out


def run(array_path: Path, *, minimum_pixels: int, max_components: int, max_size: int, city_id: str = "unspecified") -> dict[str, object]:
    raw = np.load(array_path, mmap_mode="r")
    normalized = normalize(np.asarray(raw))
    labels, count = _components(np.isfinite(normalized))
    candidates = []
    for label_id in range(1, count + 1):
        pixel_count = int((labels == label_id).sum())
        if pixel_count >= minimum_pixels:
            candidates.append((pixel_count, label_id))
    candidates.sort(reverse=True)
    results = []
    for pixel_count, label_id in candidates[:max_components]:
        rows, cols = np.where(labels == label_id)
        crop = normalized[rows.min():rows.max() + 1, cols.min():cols.max() + 1].copy()
        crop[labels[rows.min():rows.max() + 1, cols.min():cols.max() + 1] != label_id] = np.nan
        reduced = _conservative_reduce(crop, max_size)
        graph, _ = build_weighted_grid(reduced, connect8=True)
        connected = graph.number_of_nodes() >= 2 and nx.is_connected(graph)
        reduced_labels, reduced_count = _components(np.isfinite(reduced))
        subcomponents = []
        for reduced_label in range(1, reduced_count + 1):
            sub_rows, sub_cols = np.where(reduced_labels == reduced_label)
            if sub_rows.size < 2:
                continue
            sub = reduced[sub_rows.min():sub_rows.max() + 1, sub_cols.min():sub_cols.max() + 1].copy()
            sub[reduced_labels[sub_rows.min():sub_rows.max() + 1, sub_cols.min():sub_cols.max() + 1] != reduced_label] = np.nan
            metrics = _spectral_metrics(sub)
            if metrics is not None:
                metrics["reducedComponentLabel"] = int(reduced_label)
                subcomponents.append(metrics)
        item = {
            "componentLabel": int(label_id),
            "sourcePixelCount": pixel_count,
            "analyzedShape": list(reduced.shape),
            "analyzedCellCount": int(np.isfinite(reduced).sum()),
            "graphNodeCount": graph.number_of_nodes(),
            "graphEdgeCount": graph.number_of_edges(),
            "connected": connected,
            "reducedComponentCount": reduced_count,
            "spectralComponentCount": len(subcomponents),
            "spectralComponents": subcomponents,
            "spectralStatus": "computed_componentwise_diagnostic_only" if subcomponents else "blocked_no_connected_reduced_component",
        }
        if connected:
            item.update({key: value for key, value in subcomponents[0].items() if key != "reducedComponentLabel"})
        results.append(item)
    return {
        "cityId": city_id,
        "status": "diagnostic_not_promoted",
        "arrayPath": str(array_path),
        "connectivity": 8,
        "minimumSourcePixels": minimum_pixels,
        "maxComponents": max_components,
        "maxAnalyzedDimension": max_size,
        "sourceComponentCount": count,
        "components": results,
        "outputsPromoted": False,
        "metricScope": "connected reduced component",
        "limitations": ["Component-wise pilot only; no citywide metric is computed.", "Conservative block reduction retains a cell only when every source pixel is QA-valid.", "Disconnected reduced subcomponents are analyzed separately; none are bridged.", "Metrics are diagnostic candidates pending technical and local review."]
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--array", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--minimum-pixels", type=int, default=1000)
    parser.add_argument("--max-components", type=int, default=9)
    parser.add_argument("--max-size", type=int, default=120)
    parser.add_argument("--city-id", default="unspecified")
    args = parser.parse_args()
    report = run(args.array, minimum_pixels=args.minimum_pixels, max_components=args.max_components, max_size=args.max_size, city_id=args.city_id)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
