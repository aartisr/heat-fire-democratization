#!/usr/bin/env python3
"""Fill only missing city-grid cells with validated, uncertainty-labeled IDW estimates."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
from rasterio.features import geometry_mask
from rasterio.transform import Affine


def idw_predict(values: np.ndarray, target: tuple[int, int], k: int = 16, power: float = 2.0) -> tuple[float, float]:
    observed = np.argwhere(np.isfinite(values))
    if observed.size == 0:
        raise ValueError("Cannot model a cell without observed source cells")
    target_row, target_col = target
    distances = np.sqrt((observed[:, 0] - target_row) ** 2 + (observed[:, 1] - target_col) ** 2)
    keep = np.argsort(distances)[:k]
    distances = distances[keep]
    source_values = values[observed[keep, 0], observed[keep, 1]].astype(float)
    if distances[0] == 0:
        return float(source_values[0]), 0.0
    weights = 1.0 / np.maximum(distances, 1e-6) ** power
    prediction = float(np.sum(weights * source_values) / np.sum(weights))
    local_spread = float(np.sqrt(np.sum(weights * (source_values - prediction) ** 2) / np.sum(weights)))
    distance_penalty = float(0.25 * distances[0])
    return prediction, local_spread + distance_penalty


def validate(values: np.ndarray, seed: int, holdout_fraction: float) -> dict[str, float | int]:
    observed = np.argwhere(np.isfinite(values))
    rng = np.random.default_rng(seed)
    count = max(20, int(len(observed) * holdout_fraction))
    holdout_indices = rng.choice(len(observed), size=min(count, len(observed) - 1), replace=False)
    training = values.copy()
    training[observed[holdout_indices, 0], observed[holdout_indices, 1]] = np.nan
    predictions = []
    actuals = []
    for index in holdout_indices:
        row, col = (int(v) for v in observed[index])
        prediction, _ = idw_predict(training, (row, col))
        predictions.append(prediction)
        actuals.append(float(values[row, col]))
    errors = np.asarray(predictions) - np.asarray(actuals)
    return {
        "holdoutCount": int(len(errors)),
        "maeC": float(np.mean(np.abs(errors))),
        "rmseC": float(np.sqrt(np.mean(errors ** 2))),
        "p90AbsoluteErrorC": float(np.percentile(np.abs(errors), 90)),
        "seed": seed,
        "holdoutFraction": holdout_fraction,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--array", required=True, type=Path)
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--boundary", required=True, type=Path)
    parser.add_argument("--output-dir", required=True, type=Path)
    parser.add_argument("--city-id", required=True)
    args = parser.parse_args()

    values = np.load(args.array).astype("float32")
    metadata = json.loads(args.metadata.read_text(encoding="utf-8"))
    boundary = json.loads(args.boundary.read_text(encoding="utf-8"))
    geometries = [feature["geometry"] for feature in boundary["features"]] if boundary.get("type") == "FeatureCollection" else [boundary["geometry"]]
    transform = Affine(*metadata["transform_wgs84"])
    boundary_mask = geometry_mask(geometries, out_shape=values.shape, transform=transform, invert=True)
    observed_mask = np.isfinite(values) & boundary_mask
    missing = boundary_mask & ~np.isfinite(values)
    if not missing.any():
        raise ValueError("The source surface has no missing municipal cells to model")

    validation = validate(np.where(observed_mask, values, np.nan), seed=20261205, holdout_fraction=0.10)
    modeled = values.copy()
    uncertainty = np.full(values.shape, np.nan, dtype="float32")
    modeled_mask = np.zeros(values.shape, dtype=bool)
    for row, col in zip(*np.where(missing)):
        prediction, local_uncertainty = idw_predict(np.where(observed_mask, modeled, np.nan), (int(row), int(col)))
        modeled[row, col] = prediction
        uncertainty[row, col] = max(local_uncertainty, validation["rmseC"])
        modeled_mask[row, col] = True

    args.output_dir.mkdir(parents=True, exist_ok=True)
    stem = f"modis_{args.city_id}_2023_2025_1km_modeled_citywide"
    array_path = args.output_dir / f"{stem}_lst_celsius.npy"
    mask_path = args.output_dir / f"{stem}_modeled_mask.npy"
    uncertainty_path = args.output_dir / f"{stem}_uncertainty_celsius.npy"
    report_path = args.output_dir / f"{stem}_metadata.json"
    np.save(array_path, modeled.astype("float32"))
    np.save(mask_path, modeled_mask)
    np.save(uncertainty_path, uncertainty)
    report = {
        "cityId": args.city_id,
        "sourceArray": str(args.array),
        "arrayPath": str(array_path),
        "modeledMaskPath": str(mask_path),
        "uncertaintyPath": str(uncertainty_path),
        "shape": list(modeled.shape),
        "studyAreaPixelCount": int(boundary_mask.sum()),
        "observedPixelCount": int(observed_mask.sum()),
        "modeledPixelCount": int(modeled_mask.sum()),
        "coverageFraction": float(np.isfinite(modeled[boundary_mask]).sum() / boundary_mask.sum()),
        "truthStatus": "observed_plus_modeled",
        "model": {"method": "inverse_distance_weighted_nearest_observed_cells", "neighbors": 16, "power": 2.0, "noVirtualEdges": True},
        "validation": validation,
        "outputsPromoted": False,
        "citywide": True,
        "limitations": [
            "Observed MODIS values are retained unchanged; only missing municipal cells are modeled.",
            "Modeled values are spatial estimates, not satellite observations.",
            "Uncertainty is reported for modeled cells and includes local spread, distance, and held-out error.",
            "Citywide graph metrics require separate sensitivity and domain review before release.",
        ],
    }
    report_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("cityId", "studyAreaPixelCount", "observedPixelCount", "modeledPixelCount", "coverageFraction", "validation", "outputsPromoted")}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
