"""FastAPI router for bundled and run artifact inspection & downloads."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse, RedirectResponse


def create_artifacts_router(
    *,
    artifact_catalog: Callable[[], list[dict[str, object]]],
    artifact_path_by_id: Callable[[str], Path | None],
) -> APIRouter:
    router = APIRouter(tags=["artifacts"])

    @router.get("/api/v1/artifacts")
    async def list_artifacts():
        return artifact_catalog()

    @router.get("/api/v1/artifacts/{artifact_id}")
    async def artifact_download(artifact_id: str):
        path = artifact_path_by_id(artifact_id)
        if path is None:
            raise HTTPException(status_code=404, detail="Artifact not found")
        # Large city overlays are deployed as immutable static Vite assets,
        # not copied into the serverless Python bundle. Keep the artifact API
        # contract stable by redirecting those downloads to the same static
        # city-data URL used by the map lazy loader.
        repo_root = Path(__file__).resolve().parents[2]
        city_data_root = (repo_root / "data" / "cities").resolve()
        try:
            relative = path.resolve().relative_to(city_data_root)
        except ValueError:
            relative = None
        if relative is not None:
            city_id = quote(relative.parts[0], safe="")
            asset_path = "/".join(quote(part, safe="") for part in relative.parts[1:])
            return RedirectResponse(url=f"/city-data/{city_id}/{asset_path}", status_code=307)
        return FileResponse(
            path,
            filename=path.name,
            headers={"cache-control": "public, max-age=3600"},
        )

    return router
