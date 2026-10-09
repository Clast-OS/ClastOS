#!/usr/bin/env python3
"""Stdio-to-HTTP bridge between pi and the ClastOS backend.

Pi's ``mcp.json`` entries are static, but Electron picks a free backend port
on every launch and publishes it to ``~/.clastos/backend.port``. This bridge
is the static half: pi spawns it over stdio, it resolves the live port at
runtime and forwards MCP traffic to ``/mcp``.

Only tools/list and tools/call are forwarded. Server-initiated notifications
are not; pi re-discovers with ``/reload``.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import sys
import urllib.request
from pathlib import Path
from typing import NoReturn

from mcp.client.session import ClientSession
from mcp.client.streamable_http import streamablehttp_client
from mcp.server import NotificationOptions, Server
from mcp.server.models import InitializationOptions
from mcp.server.stdio import stdio_server
from mcp.types import TextContent

PORT_FILE = Path.home() / ".clastos" / "backend.port"


def fail(message: str) -> "NoReturn":
    print(f"clastos-mcp: {message}", file=sys.stderr)
    raise SystemExit(2)


def resolve_port(explicit: int | None) -> int:
    if explicit:
        return explicit
    try:
        raw = PORT_FILE.read_text(encoding="utf8").strip()
    except OSError:
        fail("ClastOS does not appear to be running (no backend.port). Open ClastOS first.")
    try:
        return int(json.loads(raw)["port"])
    except (ValueError, KeyError, TypeError):
        try:
            return int(raw)
        except ValueError:
            fail(f"Unreadable port file: {PORT_FILE}. Restart ClastOS.")
    raise AssertionError("unreachable")


def check_health(port: int) -> None:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/health", timeout=5) as resp:
            if json.loads(resp.read().decode("utf8")).get("status") == "ok":
                return
    except Exception:  # noqa: BLE001 - any failure means "not usable"
        pass
    fail(f"ClastOS backend is not answering on 127.0.0.1:{port}. Open ClastOS first.")


async def serve(port: int) -> None:
    url = f"http://127.0.0.1:{port}/mcp"
    server = Server("clastos-bridge")
    session_box: dict[str, ClientSession] = {}

    def session() -> ClientSession:
        return session_box["session"]

    @server.list_tools()
    async def _list_tools():
        return (await session().list_tools()).tools

    @server.call_tool()
    async def _call_tool(name: str, arguments: dict):
        try:
            result = await session().call_tool(name, arguments or {})
            return list(result.content)
        except Exception as exc:  # noqa: BLE001 - surfaced to the model
            return [TextContent(type="text", text=f"ClastOS error: {exc}")]

    async with streamablehttp_client(url) as (read, write, _get_session_id):
        async with ClientSession(read, write) as client_session:
            await client_session.initialize()
            session_box["session"] = client_session
            async with stdio_server() as (stdio_read, stdio_write):
                await server.run(
                    stdio_read,
                    stdio_write,
                    InitializationOptions(
                        server_name="clastos-bridge",
                        server_version="1.0.0",
                        capabilities=server.get_capabilities(
                            notification_options=NotificationOptions(),
                            experimental_capabilities={},
                        ),
                    ),
                )


def main() -> None:
    parser = argparse.ArgumentParser(description="ClastOS MCP stdio bridge for pi.")
    parser.add_argument("--port", type=int, default=None, help="Backend port (default: read backend.port).")
    args = parser.parse_args()
    port = resolve_port(args.port)
    check_health(port)
    asyncio.run(serve(port))


if __name__ == "__main__":
    main()
