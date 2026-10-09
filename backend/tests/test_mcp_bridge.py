"""Unit tests for the pi stdio bridge (port resolution + health gate).

Protocol forwarding is covered against the real endpoint in
test_mcp_server.py; the bridge itself is a thin relay, so these tests pin
its startup contract: static config, runtime port, plain-English failures.
"""
from __future__ import annotations

import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

import mcp_bridge


def test_resolve_explicit_port():
    assert mcp_bridge.resolve_port(4321) == 4321


def test_resolve_port_file_json(tmp_path, monkeypatch):
    port_file = tmp_path / "backend.port"
    port_file.write_text(json.dumps({"port": 5123, "pid": 1}))
    monkeypatch.setattr(mcp_bridge, "PORT_FILE", port_file)
    assert mcp_bridge.resolve_port(None) == 5123


def test_resolve_port_file_bare_int(tmp_path, monkeypatch):
    port_file = tmp_path / "backend.port"
    port_file.write_text("5124\n")
    monkeypatch.setattr(mcp_bridge, "PORT_FILE", port_file)
    assert mcp_bridge.resolve_port(None) == 5124


def test_resolve_missing_port_file_fails_plain(tmp_path, monkeypatch, capsys):
    monkeypatch.setattr(mcp_bridge, "PORT_FILE", tmp_path / "absent.port")
    with pytest.raises(SystemExit):
        mcp_bridge.resolve_port(None)
    assert "Open ClastOS first" in capsys.readouterr().err


def test_resolve_garbage_port_file_fails_plain(tmp_path, monkeypatch, capsys):
    port_file = tmp_path / "backend.port"
    port_file.write_text("not-a-port")
    monkeypatch.setattr(mcp_bridge, "PORT_FILE", port_file)
    with pytest.raises(SystemExit):
        mcp_bridge.resolve_port(None)
    assert "Restart ClastOS" in capsys.readouterr().err


class _HealthHandler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802 - stdlib handler name
        body = json.dumps({"status": "ok"}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


@pytest.fixture()
def health_server():
    server = HTTPServer(("127.0.0.1", 0), _HealthHandler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield server.server_port
    server.shutdown()


def test_check_health_ok(health_server):
    mcp_bridge.check_health(health_server)  # must not raise


def test_check_health_dead_port_fails_plain(capsys):
    with pytest.raises(SystemExit):
        mcp_bridge.check_health(1)  # privileged port: connection refused
    assert "Open ClastOS first" in capsys.readouterr().err
