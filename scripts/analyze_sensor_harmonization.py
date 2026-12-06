#!/usr/bin/env python3
"""Run transparent sensor-bias sensitivity scenarios for an observed union."""

from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np


def analyze(metadata_path: Path, output_path: Path) -> dict[str, object]:
    metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
    array_path = Path(metadata["arrayPath"])
    source_path = Path(metadata["sourcePath"])
    values = np.load(array_path, mmap_mode="r")
    source = np.load(source_path, mmap_mode="r")
    mean_diff = float(metadata["overlapDifferenceMeanC"])
    median_diff = float(metadata["overlapDifferenceMedianC"])
    scenarios = {
        "raw_observed_union": 0.0,
        "mean_align_ecostress_to_landsat": -mean_diff,
        "median_align_ecostress_to_landsat": -median_diff,
    }
    results = []
    for scenario, adjustment in scenarios.items():
        candidate = np.asarray(values, dtype="float32").copy()
        eco_pixels = (source == 2) | (source == 3)
        candidate[eco_pixels] = candidate[eco_pixels] + adjustment
        finite = candidate[np.isfinite(candidate)]
        results.append({
            "scenario": scenario,
            "ecostressAdjustmentC": adjustment,
            "validPixelCount": int(finite.size),
            "meanC": float(np.mean(finite)),
            "medianC": float(np.median(finite)),
            "minC": float(np.min(finite)),
            "maxC": float(np.max(finite)),
            "adjustedPixelCount": int(eco_pixels.sum()),
        })
    report = {
        "cityId": metadata["cityId"],
        "status": "harmonization_sensitivity_not_approved",
        "inputMetadata": str(metadata_path),
        "overlapDifferenceMeanC": mean_diff,
        "overlapDifferenceMedianC": median_diff,
        "scenarios": results,
        "recommendedSafetyDefault": "raw_observed_union",
        "outputsPromoted": False,
        "interpretation": "Bias-aligned values are sensitivity scenarios, not corrected observations. Choose a harmonization rule only after technical review and validation against same-day reference evidence.",
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--metadata", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    report = analyze(args.metadata, args.output)
    print(json.dumps({"status": report["status"], "scenarios": len(report["scenarios"]), "outputsPromoted": report["outputsPromoted"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
