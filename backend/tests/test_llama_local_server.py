"""Coverage for on-demand llama-server auto-start."""
import os
import stat

import pytest
from fastapi.testclient import TestClient

from agent import local_server
from agent.local_server import (
    auto_start_enabled,
    build_command,
    ensure_local_server,
    is_server_up,
    local_server_status,
    server_port,
    stop_local_server,
)
from main import app

client = TestClient(app)


@pytest.fixture(autouse=True)
def _clean_registry():
    local_server._PROCS.clear()
    yield
    for key in list(local_server._PROCS):
        proc, log_fp = local_server._PROCS.pop(key)
        try:
            if proc.poll() is None:
                proc.terminate()
        except Exception:
            pass
        try:
            log_fp.close()
        except Exception:
            pass


def _profile(**overrides):
    base = {
        "id": "p-llama",
        "provider_kind": "llama_cpp",
        "base_url": "http://127.0.0.1:8080/v1",
        "model": "bonsai-2-27b",
        "auto_start": True,
    }
    base.update(overrides)
    return base


def _make_executable(path):
    path.write_text("#!/bin/sh\nexit 0\n")
    os.chmod(path, os.stat(path).st_mode | stat.S_IXUSR)


def test_server_port_parses_v1_and_bare_urls():
    assert server_port({"base_url": "http://127.0.0.1:8080/v1"}) == 8080
    assert server_port({"base_url": "http://127.0.0.1:9090"}) == 9090
    assert server_port({"base_url": ""}) == 8080


def test_auto_start_only_for_llama_cpp_when_enabled():
    assert auto_start_enabled(_profile()) is True
    assert auto_start_enabled(_profile(auto_start=False)) is False
    assert auto_start_enabled(_profile(provider_kind="ollama")) is False


def test_build_command_requires_binary_and_gguf(tmp_path):
    with pytest.raises(RuntimeError, match="no llama-server binary"):
        build_command(_profile(local_server_binary="", local_gguf_path=""))
    with pytest.raises(RuntimeError, match="not found or not executable"):
        build_command(_profile(local_server_binary="/nope/llama-server", local_gguf_path="/nope/model.gguf"))


def test_build_command_includes_alias_and_extra_args(tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    cmd = build_command(_profile(
        local_server_binary=str(binary),
        local_gguf_path=str(gguf),
        local_extra_args="--temp 1.0",
    ))
    assert cmd[:4] == [str(binary), "-m", str(gguf), "--port"]
    assert "--alias" in cmd and "bonsai-2-27b" in cmd
    assert "--temp" in cmd and "1.0" in cmd
    # Tool calling is required by the agent, so the supervisor adds it.
    assert "--jinja" in cmd


def test_build_command_does_not_duplicate_jinja(tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    cmd = build_command(_profile(
        local_server_binary=str(binary),
        local_gguf_path=str(gguf),
        local_extra_args="--jinja --temp 1.0",
    ))
    assert cmd.count("--jinja") == 1


def test_build_command_includes_mmproj_ctx_and_ngl(tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    mmproj = tmp_path / "mmproj.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    mmproj.write_text("fake")
    cmd = build_command(_profile(
        local_server_binary=str(binary),
        local_gguf_path=str(gguf),
        local_mmproj_path=str(mmproj),
        local_ctx_size=16384,
        local_ngl=999,
        local_extra_args="",
    ))
    assert "--mmproj" in cmd and str(mmproj) in cmd
    assert "-c" in cmd and "16384" in cmd
    assert "-ngl" in cmd and "999" in cmd


def test_build_command_omits_unset_ctx_ngl_and_rejects_missing_mmproj(tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    cmd = build_command(_profile(
        local_server_binary=str(binary),
        local_gguf_path=str(gguf),
        local_ctx_size=0,
        local_ngl=-1,
    ))
    assert "-c" not in cmd
    assert "-ngl" not in cmd
    with pytest.raises(RuntimeError, match="vision projector file not found"):
        build_command(_profile(
            local_server_binary=str(binary),
            local_gguf_path=str(gguf),
            local_mmproj_path=str(tmp_path / "missing-mmproj.gguf"),
        ))


def test_build_command_rejects_missing_gguf(tmp_path):
    binary = tmp_path / "llama-server"
    _make_executable(binary)
    with pytest.raises(RuntimeError, match="GGUF model file not found"):
        build_command(_profile(local_server_binary=str(binary), local_gguf_path=str(tmp_path / "missing.gguf")))


def test_ensure_disabled_is_noop(monkeypatch):
    monkeypatch.setattr("agent.local_server.is_server_up", lambda *_a, **_k: False)
    result = ensure_local_server(_profile(auto_start=False))
    assert result == {"started": False, "reason": "disabled"}


def test_ensure_skips_spawn_when_already_running(monkeypatch):
    monkeypatch.setattr("agent.local_server.is_server_up", lambda *_a, **_k: True)

    def _boom(*_a, **_k):
        raise AssertionError("must not spawn when the server is up")

    monkeypatch.setattr("subprocess.Popen", _boom)
    result = ensure_local_server(_profile(local_server_binary="/bin/false", local_gguf_path="/bin/false"))
    assert result["reason"] == "already-running"


def test_ensure_spawns_and_waits_for_ready(monkeypatch, tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    calls = {"probes": 0}

    def _probe(_url, timeout_s=2.0):
        calls["probes"] += 1
        return calls["probes"] >= 3

    class _FakeProc:
        pid = 4242

        def poll(self):
            return None

    spawned = {}

    def _fake_popen(cmd, **_kwargs):
        spawned["cmd"] = cmd
        return _FakeProc()

    monkeypatch.setattr("agent.local_server.is_server_up", _probe)
    monkeypatch.setattr("subprocess.Popen", _fake_popen)
    monkeypatch.setattr("agent.local_server.time.sleep", lambda _s: None)
    result = ensure_local_server(_profile(local_server_binary=str(binary), local_gguf_path=str(gguf)))
    assert result["started"] is True
    assert result["pid"] == 4242
    assert spawned["cmd"][0] == str(binary)


def test_ensure_reports_immediate_exit(monkeypatch, tmp_path):
    binary = tmp_path / "llama-server"
    gguf = tmp_path / "model.gguf"
    _make_executable(binary)
    gguf.write_text("fake")
    monkeypatch.setattr("agent.local_server.is_server_up", lambda *_a, **_k: False)

    class _DeadProc:
        pid = 1
        returncode = 1

        def poll(self):
            return 1

    monkeypatch.setattr("subprocess.Popen", lambda * _a, **_k: _DeadProc())
    monkeypatch.setattr("agent.local_server.time.sleep", lambda _s: None)
    with pytest.raises(RuntimeError, match="exited immediately"):
        ensure_local_server(_profile(local_server_binary=str(binary), local_gguf_path=str(gguf)), timeout_s=2)


def test_list_models_triggers_auto_start(monkeypatch):
    seen = {}
    monkeypatch.setattr("agent.local_server.ensure_local_server", lambda profile, **_k: seen.update(called=True))
    monkeypatch.setattr(
        "agent.model_ops.request_json",
        lambda *_a, **_k: {"data": [{"id": "bonsai-2-27b"}]},
    )
    from agent.model_ops import list_models

    models = list_models(_profile(local_server_binary="/bin/llama-server", local_gguf_path="/m.gguf"))
    assert seen == {"called": True}
    assert models[0]["id"] == "bonsai-2-27b"


def test_is_server_up_false_on_refused():
    assert is_server_up("http://127.0.0.1:9", timeout_s=0.5) is False


def test_stop_returns_false_without_tracked_proc():
    assert stop_local_server("unknown-profile") is False


def test_local_server_routes(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "llama", "provider_kind": "llama_cpp",
        "base_url": "http://127.0.0.1:8080/v1", "model": "bonsai-2-27b",
        "auto_start": True,
    }).json()
    monkeypatch.setattr("api.agent_routes.local_server_route.ensure_local_server", lambda _p: {"started": True})
    monkeypatch.setattr(
        "api.agent_routes.local_server_route.local_server_status",
        lambda _p: {"running": True, "auto_start": True, "port": 8080, "pid": 7},
    )
    started = client.post(f"/agent/profiles/{profile['id']}/local-server/start")
    assert started.status_code == 200
    assert started.json()["running"] is True
    status = client.get(f"/agent/profiles/{profile['id']}/local-server/status")
    assert status.status_code == 200
    assert status.json()["port"] == 8080
    stopped = client.post(f"/agent/profiles/{profile['id']}/local-server/stop")
    assert stopped.status_code == 200


def test_local_server_start_failure_is_502(monkeypatch, tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    profile = client.post("/agent/profiles", json={
        "name": "llama", "provider_kind": "llama_cpp",
        "base_url": "http://127.0.0.1:8080/v1", "model": "bonsai-2-27b",
        "auto_start": True,
    }).json()

    def _fail(_profile):
        raise RuntimeError("Auto-start is on but no llama-server binary is set.")

    monkeypatch.setattr("api.agent_routes.local_server_route.ensure_local_server", _fail)
    res = client.post(f"/agent/profiles/{profile['id']}/local-server/start")
    assert res.status_code == 502
    assert "llama-server binary" in res.json()["detail"]


def test_local_server_status_helper(monkeypatch):
    monkeypatch.setattr("agent.local_server.is_server_up", lambda *_a, **_k: True)
    status = local_server_status(_profile())
    assert status == {"running": True, "auto_start": True, "port": 8080, "pid": None}


def test_profile_persists_local_server_fields(tmp_path):
    os.environ["CLASTOS_AGENT_PROFILE_PATH"] = str(tmp_path / "agent_profiles.json")
    created = client.post("/agent/profiles", json={
        "name": "Bonsai 2 27B", "provider_kind": "llama_cpp",
        "base_url": "http://127.0.0.1:8080/v1", "model": "bonsai-2-27b",
        "auto_start": True,
        "local_server_binary": "/usr/local/bin/llama-server",
        "local_gguf_path": "/models/bonsai.gguf",
        "local_mmproj_path": "/models/mmproj.gguf",
        "local_ctx_size": 16384,
        "local_ngl": 999,
        "local_extra_args": "--temp 1.0",
    }).json()
    assert created["auto_start"] is True
    assert created["local_gguf_path"] == "/models/bonsai.gguf"
    assert created["local_ctx_size"] == 16384
    patched = client.patch(f"/agent/profiles/{created['id']}", json={"local_ctx_size": 8192}).json()
    assert patched["local_ctx_size"] == 8192
    assert patched["local_gguf_path"] == "/models/bonsai.gguf"
