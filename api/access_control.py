from __future__ import annotations

import json
import os
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send

Role = Literal["viewer", "editor", "admin"]
_ROLE_RANK: dict[Role, int] = {"viewer": 1, "editor": 2, "admin": 3}
SAFE_HTTP_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


@dataclass(frozen=True)
class WorkspaceMembership:
    workspace_id: str
    role: Role


@dataclass(frozen=True)
class UserSession:
    user_id: str
    display_name: str
    memberships: tuple[WorkspaceMembership, ...]

    def role_for(self, workspace_id: str) -> Role | None:
        for membership in self.memberships:
            if membership.workspace_id == workspace_id:
                return membership.role
        return None


class AccessControl:
    def __init__(self, enforce_auth: bool, token_map: dict[str, UserSession]) -> None:
        self.enforce_auth = enforce_auth
        self.token_map = token_map

    @classmethod
    def from_env(cls) -> "AccessControl":
        configured_mode = os.getenv("UHD_RUNTIME_MODE", "").strip().lower()
        production_runtime = os.getenv("VERCEL", "") == "1" or configured_mode == "serverless"
        enforce_setting = os.getenv("UHD_ENFORCE_AUTH")
        enforce_auth = True if production_runtime else (
            enforce_setting.strip().lower() in {"1", "true", "yes", "on"}
            if enforce_setting is not None
            else False
        )
        payload = os.getenv("UHD_ACCESS_TOKENS", "").strip()
        # Known demo tokens are useful only for local development. Never make
        # them valid implicitly in a deployed/serverless runtime.
        token_map = cls._default_token_map() if not production_runtime else {}
        if payload:
            try:
                parsed = json.loads(payload)
                if isinstance(parsed, dict):
                    token_map = cls._parse_token_map(parsed)
            except json.JSONDecodeError:
                pass
        return cls(enforce_auth=enforce_auth, token_map=token_map or ({"demo-admin": cls._default_token_map()["demo-admin"]} if not enforce_auth else {}))

    @staticmethod
    def _default_token_map() -> dict[str, UserSession]:
        return {
            "demo-admin": UserSession(
                user_id="u-admin",
                display_name="Demo Admin",
                memberships=(
                    WorkspaceMembership(workspace_id="default", role="admin"),
                    WorkspaceMembership(workspace_id="city-lab", role="admin"),
                ),
            ),
            "demo-editor": UserSession(
                user_id="u-editor",
                display_name="Demo Editor",
                memberships=(
                    WorkspaceMembership(workspace_id="default", role="editor"),
                    WorkspaceMembership(workspace_id="city-lab", role="editor"),
                ),
            ),
            "demo-viewer": UserSession(
                user_id="u-viewer",
                display_name="Demo Viewer",
                memberships=(WorkspaceMembership(workspace_id="default", role="viewer"),),
            ),
        }

    @classmethod
    def _parse_token_map(cls, payload: dict[str, object]) -> dict[str, UserSession]:
        token_map: dict[str, UserSession] = {}
        for token, value in payload.items():
            if not isinstance(token, str) or not isinstance(value, dict):
                continue
            user_id = str(value.get("userId") or token)
            display_name = str(value.get("displayName") or user_id)
            workspace_payload = value.get("workspaces")
            memberships: list[WorkspaceMembership] = []
            if isinstance(workspace_payload, dict):
                for workspace_id, role in workspace_payload.items():
                    if not isinstance(workspace_id, str) or not isinstance(role, str):
                        continue
                    normalized_role = cls._normalize_role(role)
                    memberships.append(WorkspaceMembership(workspace_id=workspace_id, role=normalized_role))
            if not memberships:
                memberships.append(WorkspaceMembership(workspace_id="default", role="viewer"))
            token_map[token] = UserSession(
                user_id=user_id,
                display_name=display_name,
                memberships=tuple(memberships),
            )
        return token_map or cls._default_token_map()

    @staticmethod
    def _normalize_role(value: str) -> Role:
        if value == "admin":
            return "admin"
        if value == "editor":
            return "editor"
        return "viewer"

    @staticmethod
    def allows(actual_role: Role, minimum_role: Role) -> bool:
        return _ROLE_RANK[actual_role] >= _ROLE_RANK[minimum_role]

    def resolve_session(self, request: Request) -> UserSession | None:
        api_key = request.headers.get("x-api-key")
        if not api_key:
            return None
        return self.token_map.get(api_key)

    def ensure_access(self, request: Request, *, minimum_role: Role, workspace_id: str) -> UserSession:
        session = self.resolve_session(request)
        if session is None:
            if not self.enforce_auth:
                return UserSession(
                    user_id="guest",
                    display_name="Guest",
                    memberships=(WorkspaceMembership(workspace_id=workspace_id, role="admin"),),
                )
            raise HTTPException(status_code=401, detail="Missing or invalid x-api-key")

        role = session.role_for(workspace_id)
        if role is None:
            raise HTTPException(status_code=403, detail=f"No access to workspace '{workspace_id}'")
        if not self.allows(role, minimum_role):
            raise HTTPException(status_code=403, detail=f"Role '{role}' cannot perform this action")
        return session

    def list_workspaces(self, session: UserSession) -> list[dict[str, str]]:
        return [
            {"id": membership.workspace_id, "role": membership.role}
            for membership in session.memberships
        ]


class MutationAccessMiddleware:
    """Default-deny authentication boundary for every API mutation.

    This is pure ASGI middleware so it never buffers or consumes request
    bodies. New POST/PUT/PATCH/DELETE routes inherit the policy automatically;
    deterministic public calculations should be represented as bounded GET
    endpoints instead of being added to an authentication bypass list.
    """

    def __init__(
        self,
        app: ASGIApp,
        *,
        access_control_provider: Callable[[], AccessControl],
        api_prefix: str = "/api/",
        workspace_header: str = "x-workspace-id",
    ) -> None:
        self.app = app
        self.access_control_provider = access_control_provider
        self.api_prefix = api_prefix
        self.workspace_header = workspace_header

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        method = str(scope.get("method", "GET")).upper()
        path = str(scope.get("path", ""))
        if method in SAFE_HTTP_METHODS or not path.startswith(self.api_prefix):
            await self.app(scope, receive, send)
            return

        request = Request(scope, receive=receive)
        workspace_id = request.headers.get(self.workspace_header, "default").strip() or "default"
        try:
            self.access_control_provider().ensure_access(
                request,
                minimum_role="editor",
                workspace_id=workspace_id,
            )
        except HTTPException as exc:
            response = JSONResponse(
                status_code=exc.status_code,
                content={"detail": exc.detail},
                headers={"x-auth-required": "true"},
            )
            await response(scope, receive, send)
            return

        await self.app(scope, receive, send)
