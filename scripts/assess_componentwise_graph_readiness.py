#!/usr/bin/env python3
"""Assess component-wise graph eligibility without computing spectral outputs."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def assess(report_path: Path) -> dict[str, object]:
    source = json.loads(report_path.read_text(encoding="utf-8"))
    components = source.get("components", [])
    total = int(source.get("validPixelCount", 0))
    thresholds = {}
    for minimum in (2, 100, 1000):
        selected = [item for item in components if int(item["pixelCount"]) >= minimum]
        thresholds[str(minimum)] = {
            "minimumPixels": minimum,
            "eligibleComponentCount": len(selected),
            "validPixelsCovered": sum(int(item["pixelCount"]) for item in selected),
            "fractionOfValidPixelsCovered": (sum(int(item["pixelCount"]) for item in selected) / total) if total else 0.0,
        }
    return {
        "status": "diagnostic",
        "sourceReport": str(report_path),
        "connectivity": source.get("connectivity"),
        "componentCount": len(components),
        "componentWiseGraphEligibility": thresholds,
        "policyStatus": "not_approved",
        "spectralOutputsPromoted": False,
        "interpretation": "Each eligible component may be analyzed independently under review; components must not be merged, bridged, or treated as a citywide graph without an approved policy.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    result = assess(args.input)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
