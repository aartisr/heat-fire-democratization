"""Quarantined, city-neutral intake for candidate polygon boundaries.

This module converts bounded KML polygon content into GeoJSON for review. It
does not register artifacts, change the city catalog, or promote a package.
"""

from __future__ import annotations

from hashlib import sha256
import json
from pathlib import Path
import xml.etree.ElementTree as ET

from pyproj import Transformer
from shapely import make_valid, transform as transform_geometry
from shapely.geometry import mapping, shape
from shapely.ops import unary_union
from shapely.validation import explain_validity

from .cities import get_city_profile, normalize_city_key, validate_boundary_bounds


MAX_BYTES = 8 * 1024 * 1024
MAX_COORDINATES = 100_000
KML_NS = "{http://www.opengis.net/kml/2.2}"


def _ring(text: str | None) -> list[list[float]]:
    points: list[list[float]] = []
    for token in (text or "").split():
        parts = token.split(",")
        if len(parts) < 2:
            raise ValueError("KML coordinate must contain longitude and latitude.")
        longitude, latitude = float(parts[0]), float(parts[1])
        if not (-180 <= longitude <= 180 and -90 <= latitude <= 90):
            raise ValueError("KML coordinate falls outside valid WGS84 longitude/latitude ranges.")
        points.append([longitude, latitude])
        if len(points) > MAX_COORDINATES:
            raise ValueError(f"KML exceeds the {MAX_COORDINATES:,}-coordinate intake limit.")
    if len(points) < 3:
        raise ValueError("KML polygon ring must contain at least three distinct positions.")
    if points[0] != points[-1]:
        points.append(points[0])
    if len(points) < 4:
        raise ValueError("KML polygon ring is not closed and valid.")
    return points


def kml_to_geojson(raw: bytes) -> dict[str, object]:
    """Convert KML Placemark polygons into a review-only FeatureCollection."""
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError(f"KML must contain between 1 byte and {MAX_BYTES:,} bytes.")
    prefix = raw[:4096].upper()
    if b"<!DOCTYPE" in prefix or b"<!ENTITY" in prefix:
        raise ValueError("KML document types and entity declarations are not allowed.")
    try:
        root = ET.fromstring(raw)
    except ET.ParseError as exc:
        raise ValueError("KML is not well-formed XML.") from exc

    features: list[dict[str, object]] = []
    coordinate_count = 0
    for index, placemark in enumerate(root.iter(f"{KML_NS}Placemark")):
        name = placemark.findtext(f"{KML_NS}name") or f"feature-{index + 1}"
        polygons: list[list[list[list[float]]]] = []
        for polygon in placemark.iter(f"{KML_NS}Polygon"):
            outer = polygon.find(f"{KML_NS}outerBoundaryIs/{KML_NS}LinearRing/{KML_NS}coordinates")
            if outer is None:
                raise ValueError(f"Placemark {name!r} contains a polygon without an outer ring.")
            rings = [_ring(outer.text)]
            for inner in polygon.findall(f"{KML_NS}innerBoundaryIs/{KML_NS}LinearRing/{KML_NS}coordinates"):
                rings.append(_ring(inner.text))
            coordinate_count += sum(len(ring) for ring in rings)
            if coordinate_count > MAX_COORDINATES:
                raise ValueError(f"KML exceeds the {MAX_COORDINATES:,}-coordinate intake limit.")
            polygons.append(rings)
        if not polygons:
            continue
        geometry: dict[str, object] = (
            {"type": "Polygon", "coordinates": polygons[0]}
            if len(polygons) == 1
            else {"type": "MultiPolygon", "coordinates": polygons}
        )
        features.append({
            "type": "Feature",
            "properties": {"name": name, "candidateOnly": True},
            "geometry": geometry,
        })
    if not features:
        raise ValueError("KML contains no Polygon geometry inside a Placemark.")
    return {"type": "FeatureCollection", "features": features}


def inspect_boundary_candidate(
    repo_root: Path,
    city_id: str,
    input_path: Path,
    *,
    expected_area_km2: float | None = None,
    area_tolerance_pct: float = 5.0,
    repair_invalid: bool = False,
) -> tuple[dict[str, object], dict[str, object] | None]:
    """Inspect a local KML/GeoJSON candidate and return report plus GeoJSON."""
    key = normalize_city_key(city_id)
    errors: list[str] = []
    if not input_path.is_file():
        return ({
            "cityId": key, "valid": False, "candidateOnly": True,
            "registrationEligible": False, "errors": [f"Candidate file does not exist: {input_path}"],
        }, None)
    raw = input_path.read_bytes()
    digest = sha256(raw).hexdigest()
    try:
        if input_path.suffix.lower() == ".kml":
            payload = kml_to_geojson(raw)
        elif input_path.suffix.lower() in {".json", ".geojson"}:
            payload = json.loads(raw)
        else:
            raise ValueError("Candidate boundary must be KML or GeoJSON.")
        bounds = validate_boundary_bounds(key, payload)
    except (ValueError, json.JSONDecodeError, UnicodeDecodeError) as exc:
        return ({
            "cityId": key, "valid": False, "candidateOnly": True,
            "registrationEligible": False, "sha256": digest, "errors": [str(exc)],
        }, None)

    features = payload.get("features", []) if payload.get("type") == "FeatureCollection" else [payload]
    geometries = []
    output_features: list[dict[str, object]] = []
    repairs: list[dict[str, object]] = []
    source_topology_valid = True
    equal_area = Transformer.from_crs("EPSG:4326", "EPSG:6933", always_xy=True)

    def area_km2(geometry) -> float:
        return transform_geometry(geometry, equal_area.transform, interleaved=False).area / 1_000_000

    def polygonal_parts(geometry) -> list[object]:
        if geometry.geom_type in {"Polygon", "MultiPolygon"}:
            return [geometry]
        if hasattr(geometry, "geoms"):
            return [part for child in geometry.geoms for part in polygonal_parts(child)]
        return []

    for index, feature in enumerate(features):
        try:
            geometry = shape(feature["geometry"])
        except (KeyError, TypeError, ValueError) as exc:
            errors.append(f"Feature {index} has invalid geometry: {exc}")
            continue
        if geometry.geom_type not in {"Polygon", "MultiPolygon"}:
            errors.append(f"Feature {index} must be Polygon or MultiPolygon, not {geometry.geom_type}.")
        elif not geometry.is_valid:
            source_topology_valid = False
            issue = explain_validity(geometry)
            if not repair_invalid:
                errors.append(f"Feature {index} is topologically invalid: {issue}")
                continue
            repaired_raw = make_valid(geometry)
            parts = polygonal_parts(repaired_raw)
            repaired = unary_union(parts) if parts else repaired_raw
            if repaired.geom_type not in {"Polygon", "MultiPolygon"} or repaired.is_empty or not repaired.is_valid:
                errors.append(f"Feature {index} could not be repaired to valid polygonal geometry: {issue}")
                continue
            before_area = area_km2(geometry)
            after_area = area_km2(repaired)
            repairs.append({
                "feature": index,
                "method": "shapely.make_valid polygonal extraction without simplification",
                "sourceIssue": issue,
                "resultGeometryType": repaired.geom_type,
                "sourceAreaKm2": round(before_area, 6),
                "repairedAreaKm2": round(after_area, 6),
                "absoluteAreaDeltaKm2": round(abs(after_area - before_area), 6),
            })
            geometry = repaired
        elif geometry.is_empty:
            errors.append(f"Feature {index} is empty.")
            continue
        geometries.append(geometry)
        properties = dict(feature.get("properties") or {}) if isinstance(feature, dict) else {}
        properties["candidateOnly"] = True
        if repairs and repairs[-1].get("feature") == index:
            properties["topologyRepairApplied"] = True
        output_features.append({
            "type": "Feature", "properties": properties, "geometry": mapping(geometry),
        })

    area_km2 = None
    if geometries:
        area_km2 = transform_geometry(
            unary_union(geometries), equal_area.transform, interleaved=False,
        ).area / 1_000_000
        if expected_area_km2 is not None:
            tolerance = expected_area_km2 * area_tolerance_pct / 100
            if abs(area_km2 - expected_area_km2) > tolerance:
                errors.append(
                    f"Candidate area {area_km2:.2f} km² falls outside "
                    f"{expected_area_km2:.2f} km² ± {area_tolerance_pct:.1f}%."
                )

    profile = get_city_profile(key)
    report = {
        "cityId": key,
        "valid": not errors and bool(geometries),
        "candidateOnly": True,
        "registrationEligible": False,
        "sourceFile": str(input_path),
        "sha256": digest,
        "features": len(features),
        "geometryTypes": sorted({geometry.geom_type for geometry in geometries}),
        "observedBoundsWgs84": list(bounds),
        "catalogBoundsWgs84": list(profile.expected_bounds) if profile.expected_bounds else None,
        "areaKm2": round(area_km2, 4) if area_km2 is not None else None,
        "expectedAreaKm2": expected_area_km2,
        "areaTolerancePct": area_tolerance_pct if expected_area_km2 is not None else None,
        "crs": "EPSG:4326",
        "sourceTopologyValid": source_topology_valid,
        "repairApplied": bool(repairs),
        "repairs": repairs,
        "errors": errors,
        "nextSteps": [
            "Verify publisher, license, notification/version, and source URL.",
            "Compare geometry with the authoritative viewer and legal boundary description.",
            "Create provenance and validation records before any catalog registration.",
        ],
    }
    output_payload = {"type": "FeatureCollection", "features": output_features} if output_features else None
    return report, output_payload
