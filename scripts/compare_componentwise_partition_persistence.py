#!/usr/bin/env python3
"""Geometry-aligned persistence contract for component-wise graph candidates."""

from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path

from shapely.geometry import shape
from shapely.ops import unary_union


def _digest(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


def _features(path: Path) -> list[dict[str, object]]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    features = payload.get("features") if isinstance(payload, dict) else None
    if payload.get("type") != "FeatureCollection" or not isinstance(features, list) or not features:
        raise ValueError(f"{path} must be a non-empty GeoJSON FeatureCollection.")
    return [feature for feature in features if isinstance(feature, dict)]


def _union(features: list[dict[str, object]], predicate) -> object:
    geometries = [shape(feature["geometry"]) for feature in features if feature.get("geometry") and predicate(feature.get("properties", {}))]
    if not geometries:
        raise ValueError("A required comparison class has no geometry.")
    return unary_union(geometries)


def _agreement(a0, a1, b0, b1) -> tuple[float, bool]:
    domain = a0.union(a1).intersection(b0.union(b1))
    if domain.is_empty or domain.area <= 0:
        return 0.0, False
    direct = a0.intersection(b0).area + a1.intersection(b1).area
    inverted = a0.intersection(b1).area + a1.intersection(b0).area
    return max(direct, inverted) / domain.area, inverted > direct


def compare(candidate_dirs: list[Path], *, partition_floor: float = 0.75, seam_floor: float = 0.35) -> dict[str, object]:
    if len(candidate_dirs) < 2:
        raise ValueError("At least two candidate directories are required.")
    runs = []
    city_ids: set[str] = set()
    input_metadata: set[str] = set()
    for directory in candidate_dirs:
        metadata_path = directory / "overlay_candidate_metadata.json"
        metadata = json.loads(metadata_path.read_text(encoding="utf-8"))
        if metadata.get("status") != "componentwise_candidate_not_promoted" or metadata.get("outputsPromoted") is not False:
            raise ValueError(f"{directory} is not a non-promoted component-wise candidate.")
        city_ids.add(str(metadata.get("cityId")))
        input_metadata.add(str(metadata.get("inputMetadata")))
        fiedler_path = directory / "fiedler_partition_candidate.geojson"
        seam_path = directory / "cheeger_candidate.geojson"
        fiedler = _features(fiedler_path)
        seams = _features(seam_path)
        if any(feature.get("properties", {}).get("citywide") is not False for feature in (*fiedler, *seams)):
            raise ValueError("Every compared feature must retain citywide=false.")
        runs.append({
            "maxAnalyzedDimension": metadata.get("maxAnalyzedDimension"),
            "partition0": _union(fiedler, lambda props: props.get("fiedlerSide") == 0),
            "partition1": _union(fiedler, lambda props: props.get("fiedlerSide") == 1),
            "seam": _union(seams, lambda _props: True),
            "fiedlerFeatureCount": len(fiedler),
            "seamFeatureCount": len(seams),
        })
    if len(city_ids) != 1 or len(input_metadata) != 1:
        raise ValueError("Candidates must belong to one city and one input metadata artifact.")
    source_metadata = next(iter(input_metadata))
    source_path = Path(source_metadata)
    if not source_path.is_file():
        raise ValueError("Shared source metadata is missing; persistence cannot be reproduced.")
    pairs = []
    for index, left in enumerate(runs):
        for right in runs[index + 1:]:
            agreement, inverted = _agreement(left["partition0"], left["partition1"], right["partition0"], right["partition1"])
            seam_intersection = left["seam"].intersection(right["seam"]).area
            seam_overlap = seam_intersection / min(left["seam"].area, right["seam"].area)
            pairs.append({
                "leftDimension": left["maxAnalyzedDimension"],
                "rightDimension": right["maxAnalyzedDimension"],
                "partitionAreaAgreement": agreement,
                "labelInversionApplied": inverted,
                "seamOverlapCoefficient": seam_overlap,
            })
    min_partition = min(pair["partitionAreaAgreement"] for pair in pairs)
    min_seam = min(pair["seamOverlapCoefficient"] for pair in pairs)
    passes = min_partition >= partition_floor and min_seam >= seam_floor
    return {
        "schemaVersion": 1,
        "cityId": next(iter(city_ids)),
        "status": "geometry_persistence_passed_pending_independent_review" if passes else "geometry_persistence_failed_review_required",
        "sourceMetadata": source_metadata,
        "sourceMetadataSha256": _digest(source_path),
        "thresholds": {"partitionAreaAgreement": partition_floor, "seamOverlapCoefficient": seam_floor},
        "minimumPartitionAreaAgreement": min_partition,
        "minimumSeamOverlapCoefficient": min_seam,
        "comparisons": pairs,
        "runs": [{key: value for key, value in run.items() if key not in {"partition0", "partition1", "seam"}} for run in runs],
        "outputsPromoted": False,
        "interpretation": "Fiedler labels are matched with orientation invariance. Cheeger seam persistence uses overlap relative to the smaller seam area; neither metric is a citywide finding.",
        "nextStep": "Run independent-evidence comparison and accountable domain/release review; this diagnostic cannot promote overlays by itself.",
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--candidate-dir", action="append", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--partition-floor", type=float, default=0.75)
    parser.add_argument("--seam-floor", type=float, default=0.35)
    args = parser.parse_args()
    result = compare(args.candidate_dir, partition_floor=args.partition_floor, seam_floor=args.seam_floor)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
