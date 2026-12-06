"""FastAPI router exposing real component-aware spectral regularization and OSM bbox graph builders."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException
import networkx as nx
import numpy as np
from pydantic import BaseModel, Field

from core.osm_pipeline import build_osm_urban_heat_graph
from core.spectral_filter import regularized_fiedler_sweep

router = APIRouter(prefix="/api/v1", tags=["spectral-research"])


class SpectralComponentFilterRequest(BaseModel):
    islandDamping: float = Field(default=0.85, gt=0.0, le=1.0)
    gridRows: int = Field(default=4, ge=2, le=20)
    gridCols: int = Field(default=4, ge=2, le=20)
    disconnectedIslands: int = Field(default=2, ge=1, le=5)


class OsmSynthesizeGraphRequest(BaseModel):
    cityName: str = Field(default="Custom City", min_length=1, max_length=120)
    bbox: tuple[float, float, float, float] | None = None
    buildingsSample: int = Field(default=120, ge=10, le=1000)
    canopyDensity: float = Field(default=0.25, ge=0.0, le=1.0)
    seed: int = Field(default=42)


def _build_demo_coastal_graph(rows: int, cols: int, islands: int) -> nx.Graph:
    G = nx.Graph()
    node_id = 0
    for island_idx in range(islands):
        x_offset = island_idx * (cols + 3.0)
        island_nodes: list[tuple[int, int, int]] = []
        for r in range(rows):
            for c in range(cols):
                nid = node_id
                node_id += 1
                G.add_node(nid, rc=(float(r), float(c) + x_offset), island=island_idx)
                island_nodes.append((r, c, nid))
        lookup = {(r, c): nid for r, c, nid in island_nodes}
        for r in range(rows):
            for c in range(cols):
                u = lookup[(r, c)]
                for dr, dc in ((1, 0), (0, 1)):
                    v = lookup.get((r + dr, c + dc))
                    if v is not None:
                        w = 0.8 + 0.1 * ((r + c + island_idx) % 3)
                        G.add_edge(u, v, w=w, weight=w, cost=1.0 / w)
    return G


@router.post("/spectral/component-filter")
async def run_component_filter(request: SpectralComponentFilterRequest):
    try:
        G = _build_demo_coastal_graph(
            rows=request.gridRows,
            cols=request.gridCols,
            islands=request.disconnectedIslands,
        )
        metrics = regularized_fiedler_sweep(G, island_damping=request.islandDamping)
        return {
            **metrics,
            "nodeCount": G.number_of_nodes(),
            "edgeCount": G.number_of_edges(),
            "method": "virtual_nearest_node_bridge_normalized_laplacian",
            "truthStatus": "derived",
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Spectral filter computation failed: {exc}") from exc


@router.post("/osm/synthesize-graph")
async def synthesize_osm_graph(request: OsmSynthesizeGraphRequest):
    try:
        return build_osm_urban_heat_graph(
            city_name=request.cityName,
            bbox=request.bbox,
            buildings_sample=request.buildingsSample,
            canopy_density=request.canopyDensity,
            seed=request.seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"OSM graph synthesis failed: {exc}") from exc
