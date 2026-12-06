"""
Component-aware multi-component Graph Laplacian Regularizer for coastal and island urban networks.
Connects disconnected components via virtual transit/ferry bridge edges between nearest nodes
to prevent degenerate zero-eigenvalue collapse while staying symmetric PSD with zero smallest eigenvalue.
"""

from __future__ import annotations

import math
from typing import Any

import networkx as nx
import numpy as np

from .graph import normalized_laplacian


def _node_coords(G: nx.Graph, node: Any) -> tuple[float, float] | None:
    attrs = G.nodes[node]
    if "rc" in attrs and isinstance(attrs["rc"], (tuple, list)) and len(attrs["rc"]) >= 2:
        return (float(attrs["rc"][0]), float(attrs["rc"][1]))
    if "lat" in attrs and "lon" in attrs:
        return (float(attrs["lat"]), float(attrs["lon"]))
    if "x" in attrs and "y" in attrs:
        return (float(attrs["x"]), float(attrs["y"]))
    return None


def bridge_disconnected_components(
    G: nx.Graph,
    island_damping: float = 0.85,
) -> tuple[nx.Graph, list[tuple[Any, Any, float]]]:
    """Return a graph copy where disconnected components are bridged across nearest node pairs."""
    if not (0.0 < island_damping <= 1.0):
        raise ValueError("island_damping must be in (0, 1]")

    bridged = G.copy()
    components = [sorted(comp, key=str) for comp in nx.connected_components(bridged)]
    if len(components) <= 1:
        return bridged, []

    edges = [float(d.get("w", d.get("weight", 1.0))) for _, _, d in bridged.edges(data=True)]
    median_weight = float(np.median(edges)) if edges else 1.0
    bridge_base_weight = max(1e-4, median_weight * island_damping * 0.1)

    added_bridges: list[tuple[Any, Any, float]] = []
    anchor_comp = components[0]
    for other_comp in components[1:]:
        best_pair: tuple[Any, Any] | None = None
        best_dist = math.inf
        for u in anchor_comp:
            cu = _node_coords(bridged, u)
            for v in other_comp:
                cv = _node_coords(bridged, v)
                if cu is not None and cv is not None:
                    d = math.hypot(cu[0] - cv[0], cu[1] - cv[1])
                else:
                    d = 1.0
                if d < best_dist:
                    best_dist = d
                    best_pair = (u, v)
                    if cu is None or cv is None:
                        break
            if best_pair is not None and _node_coords(bridged, best_pair[0]) is None:
                break
        if best_pair is not None:
            u, v = best_pair
            weight = float(bridge_base_weight / max(1.0, best_dist))
            bridged.add_edge(u, v, w=weight, weight=weight, cost=1.0 / max(weight, 1e-9), bridge=True)
            added_bridges.append((u, v, weight))
            anchor_comp = anchor_comp + other_comp

    return bridged, added_bridges


def compute_component_aware_laplacian(
    G: nx.Graph,
    island_damping: float = 0.85,
):
    """Compute the normalized Laplacian after inter-component virtual bridge coupling."""
    bridged, _ = bridge_disconnected_components(G, island_damping=island_damping)
    Lnorm, _, _ = normalized_laplacian(bridged)
    return Lnorm


def regularized_fiedler_sweep(
    G: nx.Graph,
    island_damping: float = 0.85,
) -> dict[str, Any]:
    """Compute raw and component-bridged Fiedler spectrum for coastal/island graphs."""
    n = G.number_of_nodes()
    components_count = nx.number_connected_components(G) if n > 0 else 0
    if n < 2:
        return {
            "raw_lambda2": 0.0,
            "regularized_lambda2": 0.0,
            "fiedler_norm": 0.0,
            "components_count": components_count,
            "bridges_added": 0,
            "damping_applied": island_damping,
            "status": "insufficient_nodes",
        }

    L_raw, _, _ = normalized_laplacian(G)
    raw_dense = L_raw.toarray() if hasattr(L_raw, "toarray") else np.asarray(L_raw, dtype=float)
    raw_vals = np.linalg.eigvalsh(raw_dense)
    raw_lambda2 = float(raw_vals[1]) if len(raw_vals) > 1 else 0.0

    bridged, bridges = bridge_disconnected_components(G, island_damping=island_damping)
    L_reg, _, _ = normalized_laplacian(bridged)

    lambda2 = 0.0
    fiedler_vec = np.zeros(n)
    try:
        if hasattr(L_reg, "tocsc") and n > 32:
            from scipy.sparse.linalg import eigsh

            vals, vecs = eigsh(L_reg.tocsc(), k=2, which="SM")
            order = np.argsort(vals)
            lambda2 = float(vals[order[1]])
            fiedler_vec = vecs[:, order[1]]
        else:
            raise RuntimeError("use dense eigh")
    except Exception:
        dense_L = L_reg.toarray() if hasattr(L_reg, "toarray") else np.asarray(L_reg, dtype=float)
        vals, vecs = np.linalg.eigh(dense_L)
        order = np.argsort(vals)
        lambda2 = float(vals[order[1]]) if len(vals) > 1 else 0.0
        fiedler_vec = vecs[:, order[1]] if len(vals) > 1 else np.zeros(n)

    return {
        "raw_lambda2": round(max(0.0, raw_lambda2), 6),
        "regularized_lambda2": round(max(0.0, lambda2), 6),
        "fiedler_norm": round(float(np.linalg.norm(fiedler_vec)), 4),
        "components_count": components_count,
        "bridges_added": len(bridges),
        "damping_applied": island_damping,
        "status": "regularized_success",
    }
