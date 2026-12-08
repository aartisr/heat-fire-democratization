"""Regression contracts for deployment-safe ASGI request logging."""

import asyncio

from fastapi.responses import JSONResponse
from starlette.requests import Request

from api.error_handling import RequestResponseLoggingMiddleware


def test_request_logging_does_not_preconsume_json_body(monkeypatch):
    body_reads = 0
    original_body = Request.body

    async def tracked_body(request):
        nonlocal body_reads
        body_reads += 1
        return await original_body(request)

    monkeypatch.setattr(Request, "body", tracked_body)

    async def request():
        consumed = False

        async def receive():
            nonlocal consumed
            if consumed:
                return {"type": "http.disconnect"}
            consumed = True
            return {
                "type": "http.request",
                "body": b'{"cityId":"boston","budgetUsd":250000}',
                "more_body": False,
            }

        request = Request(
            {
                "type": "http",
                "http_version": "1.1",
                "method": "POST",
                "scheme": "http",
                "path": "/echo",
                "raw_path": b"/echo",
                "query_string": b"",
                "headers": [(b"content-type", b"application/json"), (b"content-length", b"41")],
                "client": ("test", 123),
                "server": ("test", 80),
            },
            receive,
        )

        async def call_next(inner_request):
            # The logging middleware must leave the stream untouched for the
            # framework's parser or downstream endpoint.
            assert body_reads == 0
            assert await inner_request.body() == b'{"cityId":"boston","budgetUsd":250000}'
            return JSONResponse({"ok": True})

        middleware = RequestResponseLoggingMiddleware(lambda _scope, _receive, _send: None)
        return await middleware.dispatch(request, call_next)

    response = asyncio.run(request())
    assert response.status_code == 200
    assert body_reads == 1
