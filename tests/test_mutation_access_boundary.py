"""Architecture contracts for the generic API mutation boundary."""

import asyncio
import re

import httpx
from fastapi import FastAPI

import api.main as api_main
from api.access_control import (
    AccessControl,
    MutationAccessMiddleware,
    UserSession,
    WorkspaceMembership,
)


def test_authenticated_mutation_body_reaches_downstream_unchanged():
    access_control = AccessControl(
        enforce_auth=True,
        token_map={
            "editor-token": UserSession(
                user_id="editor",
                display_name="Editor",
                memberships=(WorkspaceMembership(workspace_id="default", role="editor"),),
            )
        },
    )
    app = FastAPI()
    app.add_middleware(
        MutationAccessMiddleware,
        access_control_provider=lambda: access_control,
    )

    @app.post("/api/v1/echo")
    async def echo(payload: dict[str, object]):
        return payload

    async def request():
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            denied = await client.post("/api/v1/echo", json={"value": 1})
            allowed = await client.post(
                "/api/v1/echo",
                headers={"x-api-key": "editor-token"},
                json={"value": 2},
            )
            return denied, allowed

    denied, allowed = asyncio.run(request())
    assert denied.status_code == 401
    assert denied.headers["x-auth-required"] == "true"
    assert allowed.status_code == 200
    assert allowed.json() == {"value": 2}


def test_every_registered_api_mutation_is_intercepted_before_route_execution(monkeypatch):
    """Future write routes must fail closed with JSON, never a platform 500."""
    monkeypatch.setattr(api_main, "_ACCESS_CONTROL", AccessControl(enforce_auth=True, token_map={}))
    # OpenAPI is the stable flattened route inventory across FastAPI versions;
    # recent releases retain included routers as nested route objects.
    write_routes = sorted(
        (method.upper(), route_path)
        for route_path, operations in api_main.app.openapi()["paths"].items()
        if route_path.startswith("/api/")
        for method in operations
        if method.upper() not in {"GET", "HEAD", "OPTIONS", "PARAMETERS"}
    )
    assert write_routes
    assert ("POST", "/api/v1/scenarios/what-if") in write_routes
    assert ("POST", "/api/v1/runs") in write_routes

    async def request_all():
        transport = httpx.ASGITransport(app=api_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            responses = []
            for method, route_path in write_routes:
                concrete_path = re.sub(r"\{[^}]+\}", "contract-value", route_path)
                responses.append((method, route_path, await client.request(method, concrete_path, json={})))
            return responses

    for method, route_path, response in asyncio.run(request_all()):
        assert response.status_code == 401, (method, route_path, response.text)
        assert response.headers["content-type"].startswith("application/json")
        assert response.headers["x-auth-required"] == "true"
        assert response.headers.get("x-request-id")
        assert response.json() == {"detail": "Missing or invalid x-api-key"}


def test_public_computation_previews_remain_available_when_mutations_require_auth(monkeypatch):
    monkeypatch.setattr(api_main, "_ACCESS_CONTROL", AccessControl(enforce_auth=True, token_map={}))

    async def request_all():
        transport = httpx.ASGITransport(app=api_main.app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            scenario = await client.get(
                "/api/v1/scenarios/preview",
                params={"city_id": "boston", "budget_usd": 250_000},
            )
            graph = await client.get(
                "/api/v1/mitigation-lab/graph-delta/preview",
                params={"redundantLinks": 2},
            )
            robustness = await client.get(
                "/api/v1/robustness/lab/preview",
                params={"edgeRetention": 0.65, "trials": 64, "redundantLinks": 2},
            )
            return scenario, graph, robustness

    scenario, graph, robustness = asyncio.run(request_all())
    assert scenario.status_code == 200
    assert graph.status_code == 200
    assert graph.json()["redundantLinks"] == 2
    assert robustness.status_code == 200
    assert len(robustness.json()["pValues"]) > 0
