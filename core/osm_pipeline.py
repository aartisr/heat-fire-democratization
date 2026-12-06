"""
OpenStreetMap spatial extraction & synthetic fallback thermal graph builder.
Supports live Overpass extraction when supplied a fetcher/network access,
and deterministically synthesizes bbox-calibrated fallback topologies with explicit provenance.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any
import networkx as nx
import numpy as np

from .graph import normalized_laplacian
from .cities import get_city_profile


def build_osm_urban_heat_graph(
    city_name: str,
    bbox: tuple[float, float, float, float] | None = None,
    buildings_sample: int = 500,
    canopy_density: float = 0.25,
    seed: int = 42,
    overpass_fetcher: Callable[[str, tuple[float, float, float, float]], list[dict[str, float]]] | None = None,
) -> dict[str, Any]:
    """Construct a spatial urban heat graph from live Overpass features or deterministic bbox topology."""
    if bbox is None:
        expected_bounds = get_city_profile(city_name).expected_bounds
        if expected_bounds is None:
            raise ValueError("bbox is required for an unregistered city")
        min_lon, min_lat, max_lon, max_lat = expected_bounds
    else:
        min_lon, min_lat, max_lon, max_lat = bbox
    if max_lon <= min_lon or max_lat <= min_lat:
        raise ValueError("bbox must be (min_lon, min_lat, max_lon, max_lat) with positive span")

    num_nodes = min(max(int(buildings_sample), 10), 1000)
    rng = np.random.default_rng(seed)

    live_features: list[dict[str, float]] = []
    provenance_mode = "synthetic_bbox_topology"
    if overpass_fetcher is not None:
        try:
            fetched = overpass_fetcher(city_name, (min_lon, min_lat, max_lon, max_lat))
            if fetched:
                live_features = fetched[:num_nodes]
                provenance_mode = "overpass_live"
        except Exception:
            live_features = []

    G = nx.Graph()
    if live_features:
        lats = np.array([float(item["lat"]) for item in live_features], dtype=float)
        lons = np.array([float(item["lon"]) for item in live_features], dtype=float)
        heights = np.array([float(item.get("height", 12.0)) for item in live_features], dtype=float)
        canopy_cover = np.array([float(item.get("canopy", canopy_density)) for item in live_features], dtype=float)
    else:
        lats = rng.uniform(min_lat, max_lat, size=num_nodes)
        lons = rng.uniform(min_lon, max_lon, size=num_nodes)
        heights = rng.exponential(scale=14.0, size=num_nodes) + 3.0
        has_canopy = rng.binomial(1, p=float(np.clip(canopy_density, 0.0, 1.0)), size=num_nodes)
        canopy_cover = has_canopy * rng.uniform(0.2, 0.9, size=num_nodes)

    count = len(lats)
    for i in range(count):
        G.add_node(
            i,
            lat=float(lats[i]),
            lon=float(lons[i]),
            height=float(heights[i]),
            canopy=float(canopy_cover[i]),
            surface_albedo=0.15 if canopy_cover[i] > 0.4 else 0.08,
        )

    coords = np.column_stack((lats, lons))
    scale_ref = max(1e-4, float(np.hypot(max_lon - min_lon, max_lat - min_lat)) * 0.25)
    k_neighbors = min(4, max(1, count - 1))
    for i in range(count):
        dists = np.linalg.norm(coords - coords[i], axis=1)
        nearest = np.argsort(dists)[1 : 1 + k_neighbors]
        for n_idx in nearest:
            dist = float(dists[n_idx])
            weight = max(1e-6, float(np.exp(-dist / scale_ref)))
            G.add_edge(i, int(n_idx), w=weight, weight=weight, dist=dist)

    if count > 2:
        Lnorm, _, _ = normalized_laplacian(G)
        dense_L = Lnorm.toarray() if hasattr(Lnorm, "toarray") else np.asarray(Lnorm, dtype=float)
        vals = np.linalg.eigvalsh(dense_L)
        spectral_gap = float(vals[1]) if len(vals) > 1 else 0.0
    else:
        spectral_gap = 0.0

    return {
        "status": "ready",
        "city": city_name,
        "bbox": [min_lon, min_lat, max_lon, max_lat],
        "nodes": G.number_of_nodes(),
        "edges": G.number_of_edges(),
        "spectral_gap_lambda2": round(spectral_gap, 4),
        "mean_building_height_m": round(float(np.mean(heights)), 2) if count else 0.0,
        "mean_canopy_fraction": round(float(np.mean(canopy_cover)), 3) if count else 0.0,
        "provenance": provenance_mode,
        "truthStatus": "observed" if provenance_mode == "overpass_live" else "synthetic_fixture",
        "payload": (
            "Spatial heat graph built from live Overpass building/canopy features"
            if provenance_mode == "overpass_live"
            else "Deterministic synthetic fallback graph calibrated to bbox (no live Overpass connection configured)"
        ),
    }
