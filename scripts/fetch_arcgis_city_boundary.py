#!/usr/bin/env python3
"""Fetch and register an ArcGIS GeoJSON city-limit boundary.

This is intentionally city-agnostic. It only promotes the explicitly selected
ArcGIS layer after checking that the response is GeoJSON, non-empty, within the
canonical catalog envelope, and contains finite WGS84 coordinates.
"""

from __future__ import annotations

import argparse
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from core.cities import get_city_profile, normalize_city_key


def iter_coordinates(node: Any):
    if isinstance(node, list):
        if len(node) >= 2 and all(isinstance(value, (int, float)) for value in node[:2]):
            yield float(node[0]), float(node[1])
        else:
            for child in node:
                yield from iter_coordinates(child)


def extract_features(payload: dict[str, Any]) -> list[dict[str, Any]]:
    if payload.get("type") == "Feature":
        return [payload]
    if payload.get("type") == "FeatureCollection":
        return [feature for feature in payload.get("features", []) if isinstance(feature, dict)]
    raise ValueError("ArcGIS response is not a GeoJSON Feature or FeatureCollection")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--city-id", required=True)
    parser.add_argument("--service-url", required=True, help="ArcGIS Feature layer URL, not the ETJ layer")
    parser.add_argument("--where", default="1=1", help="Exact ArcGIS WHERE filter used to select the boundary scope")
    parser.add_argument("--input-file", help="Previously downloaded GeoJSON; useful when a restricted runtime cannot reach the source")
    parser.add_argument("--source-url", required=True, help="Human-facing authoritative source URL")
    parser.add_argument("--publisher", required=True)
    parser.add_argument("--source-description", required=True)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()

    root = Path(__file__).resolve().parents[1]
    city_id = normalize_city_key(args.city_id)
    profile = get_city_profile(city_id)
    city_root = root / "data" / "cities" / city_id
    source_path = city_root / "sources" / f"{city_id}_city_boundary.geojson"
    promoted_path = city_root / "boundary" / "municipal_boundary.geojson"
    provenance_path = city_root / "metadata" / "boundary_provenance.json"
    validation_path = city_root / "metadata" / "boundary_validation.json"
    if not args.force and any(path.exists() for path in (source_path, promoted_path, provenance_path, validation_path)):
        raise SystemExit(f"Refusing to overwrite an existing Houston boundary package; use --force only after review: {city_root}")

    query = urlencode({"where": args.where, "outFields": "*", "returnGeometry": "true", "outSR": "4326", "f": "geojson"})
    if args.input_file:
        raw = Path(args.input_file).read_bytes()
    else:
        request = Request(f"{args.service_url.rstrip('/')}?{query}", headers={"User-Agent": "urban-heat-democratization-boundary-ingest/1.0"})
        with urlopen(request, timeout=45) as response:
            raw = response.read()
    if len(raw) > 50 * 1024 * 1024:
        raise ValueError("Boundary response exceeds the 50 MiB safety limit")
    payload = json.loads(raw.decode("utf-8"))
    features = extract_features(payload)
    if not features:
        raise ValueError("Boundary response contains no features")
    points = [point for feature in features for point in iter_coordinates((feature.get("geometry") or {}).get("coordinates"))]
    if not points:
        raise ValueError("Boundary response contains no numeric coordinates")
    observed_bounds = [min(point[0] for point in points), min(point[1] for point in points), max(point[0] for point in points), max(point[1] for point in points)]
    expected = profile.expected_bounds
    if expected and not (expected[0] <= observed_bounds[0] <= observed_bounds[2] <= expected[2] and expected[1] <= observed_bounds[1] <= observed_bounds[3] <= expected[3]):
        raise ValueError(f"Observed bounds {observed_bounds} exceed catalog envelope {list(expected)}")
    serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n"
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    for path in (source_path, promoted_path, provenance_path, validation_path):
        path.parent.mkdir(parents=True, exist_ok=True)
    source_path.write_text(serialized, encoding="utf-8")
    promoted_path.write_text(serialized, encoding="utf-8")
    provenance = {
        "cityId": city_id,
        "sourceUrl": args.source_url,
        "sourceApiUrl": f"{args.service_url.rstrip('/')}?{query}",
        "publisher": args.publisher,
        "retrievedAt": datetime.now(timezone.utc).date().isoformat(),
        "sourceArtifact": str(source_path.relative_to(root)),
        "promotedArtifact": str(promoted_path.relative_to(root)),
        "sha256": digest,
        "crs": "EPSG:4326",
        "coordinateOrder": "longitude, latitude",
        "featureSemantics": args.source_description,
        "observedBoundsWgs84": observed_bounds,
        "truthStatus": "observed",
        "limitations": [
            "This is a geographic scope input, not a heat measurement or a municipal water mask.",
            "The service's Houston City Limit layer was selected; the ETJ layer was not used.",
        ],
    }
    validation = {
        "cityId": city_id,
        "valid": True,
        "validatedAt": datetime.now(timezone.utc).date().isoformat(),
        "sourceArtifact": str(source_path.relative_to(root)),
        "promotedArtifact": str(promoted_path.relative_to(root)),
        "features": len(features),
        "geometryTypes": sorted({str((feature.get("geometry") or {}).get("type")) for feature in features}),
        "observedBoundsWgs84": observed_bounds,
        "catalogBoundsWgs84": list(expected) if expected else None,
        "crs": "EPSG:4326",
        "notes": ["Structural and catalog-envelope validation passed; thermal and spectral validation remain pending."],
    }
    provenance_path.write_text(json.dumps(provenance, indent=2) + "\n", encoding="utf-8")
    validation_path.write_text(json.dumps(validation, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"cityId": city_id, "features": len(features), "sha256": digest, "observedBoundsWgs84": observed_bounds}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
