#!/usr/bin/env python3
"""Derive a non-promoted action-readiness candidate from aligned overlays."""

from __future__ import annotations

import argparse
import json
from pathlib import Path


def build_candidate(heatmap_path: Path, cooling_path: Path, output_path: Path, city_id: str) -> dict[str, object]:
    heatmap = json.loads(heatmap_path.read_text(encoding="utf-8"))
    cooling = json.loads(cooling_path.read_text(encoding="utf-8"))
    heat_features = heatmap.get("features", [])
    cooling_features = cooling.get("features", [])
    if heatmap.get("type") != "FeatureCollection" or cooling.get("type") != "FeatureCollection":
        raise ValueError("Both inputs must be GeoJSON FeatureCollections.")
    if not heat_features or len(heat_features) != len(cooling_features):
        raise ValueError("Thermal and cooling candidate layers must be non-empty and aligned.")

    temperatures = [float(feature.get("properties", {}).get("temperatureC")) for feature in heat_features]
    if not all(value == value for value in temperatures):
        raise ValueError("Every thermal candidate feature must have a finite temperatureC.")
    minimum = min(temperatures)
    span = max(1e-6, max(temperatures) - minimum)
    features = []
    for index, (heat, cooling_feature) in enumerate(zip(heat_features, cooling_features)):
        heat_props = heat.get("properties", {})
        cooling_props = cooling_feature.get("properties", {})
        if heat_props.get("componentId") != cooling_props.get("componentId") or heat_props.get("spectralComponentId") != cooling_props.get("spectralComponentId"):
            raise ValueError(f"Candidate feature alignment mismatch at index {index}.")
        access_score = float(cooling_props.get("coolingAccessScore", cooling_props.get("cooling_access_score")))
        cooling_constraint = 100.0 - access_score
        heat_need = ((float(heat_props["temperatureC"]) - minimum) / span) * 100.0
        signal = max(0.0, min(100.0, 0.6 * heat_need + 0.4 * cooling_constraint))
        features.append({
            "type": "Feature",
            "geometry": heat.get("geometry"),
            "properties": {
                "overlayType": "action_readiness_candidate",
                "truthStatus": "derived_candidate",
                "citywide": False,
                "data_scope": "connected_component_only",
                "componentId": heat_props.get("componentId"),
                "spectralComponentId": heat_props.get("spectralComponentId"),
                "temperatureC": float(heat_props["temperatureC"]),
                "cooling_access_score": access_score,
                "cooling_access": cooling_constraint,
                "street_intervention_signal": round(signal, 2),
                "action_readiness_method": "0.6 normalized land-surface-temperature need + 0.4 cooling-access constraint",
                "interpretation": "Derived investigation signal, not a site recommendation, impact forecast, or approved project.",
            },
        })
    payload = {
        "type": "FeatureCollection",
        "features": features,
        "metadata": {
            "cityId": city_id,
            "status": "action_readiness_candidate_not_promoted",
            "outputsPromoted": False,
            "formula": "0.6 normalized land-surface-temperature need + 0.4 cooling-access constraint",
            "sourceHeatmap": str(heatmap_path),
            "sourceCooling": str(cooling_path),
            "limitations": [
                "Component-level candidate only; not a citywide ranking.",
                "Derived from observed-derived land-surface temperature and inferred cooling linkage.",
                "Requires technical, local/domain, and release review before promotion.",
            ],
        },
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    return {"cityId": city_id, "featureCount": len(features), "outputsPromoted": False, "output": str(output_path)}


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--heatmap", required=True, type=Path)
    parser.add_argument("--cooling", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    print(json.dumps(build_candidate(args.heatmap, args.cooling, args.output, args.city_id), indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
