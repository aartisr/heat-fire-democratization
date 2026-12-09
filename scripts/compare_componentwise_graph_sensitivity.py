#!/usr/bin/env python3
"""Compare non-promoted component-wise graph diagnostics across resolutions."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def compare(paths: list[Path]) -> dict[str, object]:
    if len(paths) < 2:
        raise ValueError("At least two diagnostic reports are required.")
    reports = [json.loads(path.read_text(encoding="utf-8")) for path in paths]
    city_ids = {report.get("cityId") for report in reports}
    arrays = {report.get("arrayPath") for report in reports}
    if len(city_ids) != 1 or len(arrays) != 1:
        raise ValueError("Sensitivity reports must describe the same city and source array.")
    if any(report.get("status") != "diagnostic_not_promoted" or report.get("outputsPromoted") is not False for report in reports):
        raise ValueError("Sensitivity comparison accepts only non-promoted diagnostics.")
    runs = []
    for path, report in zip(paths, reports, strict=True):
        components = report.get("components", [])
        spectral = components[0].get("spectralComponents", []) if components else []
        if not spectral:
            raise ValueError(f"{path} has no analyzable spectral component.")
        dominant = max(spectral, key=lambda item: int(item.get("analyzedCellCount", 0)))
        runs.append({
            "report": str(path),
            "maxAnalyzedDimension": report["maxAnalyzedDimension"],
            "analyzedCellCount": dominant["analyzedCellCount"],
            "lambda2": dominant["lambda2"],
            "cheegerConductance": dominant["cheegerConductance"],
            "fiedlerCutSize": dominant["fiedlerCutSize"],
            "reducedComponentCount": components[0]["reducedComponentCount"],
        })
    conductance = [float(run["cheegerConductance"]) for run in runs]
    ratio = max(conductance) / min(conductance)
    return {
        "schemaVersion": 1,
        "cityId": next(iter(city_ids)),
        "status": "scale_sensitive_review_required" if ratio > 1.25 else "metric_range_stable_partition_review_required",
        "sourceArray": next(iter(arrays)),
        "runs": sorted(runs, key=lambda run: int(run["maxAnalyzedDimension"])),
        "conductanceMaxMinRatio": ratio,
        "partitionPersistenceAssessed": False,
        "outputsPromoted": False,
        "interpretation": "Metric magnitude changes with conservative graph resolution. Spatial partition persistence requires a separate geometry-aligned comparison before release.",
        "nextStep": "Compare aligned Fiedler partitions and Cheeger seams across scales; do not promote from metric similarity alone.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", action="append", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    payload = compare(args.report)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(payload, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
