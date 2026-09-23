"""On-demand supervisor for local llama.cpp servers.

A `llama_cpp` profile with `auto_start` set stores everything needed to run
the model itself (`local_server_binary`, `local_gguf_path`, optional
`local_extra_args`). `ensure_local_server(...)` starts `llama-server` when the
configured `base_url` is not responding and waits until `/models` answers.

Spawned servers are intentionally detached (`start_new_session=True`) so they
survive backend restarts — the user asked to never start llama manually.
The in-memory registry only prevents duplicate spawns inside one backend
process; an already-listening port is always reused, even from a previous run.
"""
from __future__ import annotations

import logging
import os
import shlex
import subprocess
import threading
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlparse
from urllib.request import urlopen

logger = logging.getLogger(__name__)

AUTO_START_KINDS = {"llama_cpp"}
DEFAULT_PORT = 8080

_LOCK = threading.Lock()
_PROCS: dict[str, tuple[subprocess.Popen[bytes], Any]] = {}


def auto_start_enabled(profile: dict[str, Any]) -> bool:
    return bool(profile.get("provider_kind") in AUTO_START_KINDS and profile.get("auto_start"))


def server_port(profile: dict[str, Any]) -> int:
    try:
        parsed = urlparse(profile.get("base_url") or "")
        if parsed.port:
            return int(parsed.port)
    except (TypeError, ValueError):
        pass
    return DEFAULT_PORT


def _profile_key(profile: dict[str, Any]) -> str:
    return str(profile.get("id") or profile.get("base_url") or "llama_cpp")


def _log_path(profile: dict[str, Any]) -> Path:
    base = Path.home() / ".clastos" / "logs"
    base.mkdir(parents=True, exist_ok=True)
    safe = "".join(c if c.isalnum() else "-" for c in _profile_key(profile))[:40]
    return base / f"llama-server-{safe}.log"


def is_server_up(base_url: str, timeout_s: float = 2.0) -> bool:
    url = (base_url or "").rstrip("/") + "/models"
    try:
        with urlopen(url, timeout=timeout_s):
            return True
    except Exception:
        return False


def build_command(profile: dict[str, Any]) -> list[str]:
    binary = str(profile.get("local_server_binary") or "").strip()
    if not binary:
        raise RuntimeError(
            "Auto-start is on but no llama-server binary is set. "
            "Edit the profile, set the llama-server path, and save."
        )
    if not os.path.isfile(binary) or not os.access(binary, os.X_OK):
        raise RuntimeError(
            f"Auto-start failed: llama-server binary not found or not executable: {binary}"
        )
    gguf = str(profile.get("local_gguf_path") or "").strip()
    if not gguf:
        raise RuntimeError(
            "Auto-start is on but no GGUF model file is set. "
            "Edit the profile, set the .gguf path, and save."
        )
    if not os.path.isfile(gguf):
        raise RuntimeError(f"Auto-start failed: GGUF model file not found: {gguf}")
    cmd: list[str] = [binary, "-m", gguf, "--port", str(server_port(profile))]
    model = str(profile.get("model") or "").strip()
    if model:
        cmd += ["--alias", model]
    mmproj = str(profile.get("local_mmproj_path") or "").strip()
    if mmproj:
        if not os.path.isfile(mmproj):
            raise RuntimeError(f"Auto-start failed: vision projector file not found: {mmproj}")
        cmd += ["--mmproj", mmproj]
    extra = profile.get("local_extra_args") or ""
    if isinstance(extra, str):
        cmd += shlex.split(extra) if extra.strip() else []
    else:
        cmd += [str(part) for part in extra]
    try:
        ctx_size = int(profile.get("local_ctx_size") or 0)
    except (TypeError, ValueError):
        ctx_size = 0
    if ctx_size > 0:
        cmd += ["-c", str(ctx_size)]
    try:
        ngl = int(profile.get("local_ngl") if profile.get("local_ngl") is not None else -1)
    except (TypeError, ValueError):
        ngl = -1
    if ngl >= 0:
        cmd += ["-ngl", str(ngl)]
    if "--jinja" not in cmd:
        # The agent drives the model through OpenAI-style tool calls, which
        # need Jinja template processing on the server. Appended last so an
        # explicit user flag is never duplicated.
        cmd.append("--jinja")
    return cmd


def _wait_ready(base_url: str, proc: subprocess.Popen[bytes], timeout_s: float) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(
                f"llama-server exited immediately (code {proc.returncode}). "
                "Run the same command in a terminal to see the error."
            )
        if is_server_up(base_url, timeout_s=1.0):
            return
        time.sleep(0.5)
    raise RuntimeError(
        f"Started llama-server but it did not answer at {base_url} within {timeout_s:.0f}s. "
        "Check the GGUF path and that the port is free."
    )


def ensure_local_server(profile: dict[str, Any], timeout_s: float = 45.0) -> dict[str, Any]:
    """Start the configured llama-server if needed. No-op unless enabled."""
    if not auto_start_enabled(profile):
        return {"started": False, "reason": "disabled"}
    base_url = str(profile.get("base_url") or "").rstrip("/")
    if not base_url:
        raise RuntimeError("Auto-start failed: the profile has no Base URL set.")
    if is_server_up(base_url):
        return {"started": False, "reason": "already-running", "port": server_port(profile)}
    key = _profile_key(profile)
    with _LOCK:
        tracked = _PROCS.get(key)
        proc = tracked[0] if tracked else None
        if proc is not None and proc.poll() is None:
            live = True
        else:
            if tracked is not None:
                _PROCS.pop(key, None)
            cmd = build_command(profile)
            log_path = _log_path(profile)
            log_fp = open(log_path, "ab")
            logger.info("Auto-starting llama-server for profile %s: %s", key, " ".join(cmd))
            try:
                proc = subprocess.Popen(
                    cmd,
                    stdout=log_fp,
                    stderr=subprocess.STDOUT,
                    stdin=subprocess.DEVNULL,
                    start_new_session=True,
                )
            except Exception as exc:
                log_fp.close()
                raise RuntimeError(f"Auto-start failed: could not launch llama-server ({exc}).") from exc
            _PROCS[key] = (proc, log_fp)
            live = False
    try:
        _wait_ready(base_url, proc, timeout_s)
    except Exception:
        if not live:
            pass
        raise
    return {"started": not live, "port": server_port(profile), "pid": proc.pid}


def local_server_status(profile: dict[str, Any]) -> dict[str, Any]:
    key = _profile_key(profile)
    with _LOCK:
        tracked = _PROCS.get(key)
        pid = tracked[0].pid if tracked and tracked[0].poll() is None else None
    base_url = str(profile.get("base_url") or "").rstrip("/")
    return {
        "running": bool(base_url and is_server_up(base_url)),
        "auto_start": auto_start_enabled(profile),
        "port": server_port(profile),
        "pid": pid,
    }


def stop_local_server(profile_id: str) -> bool:
    with _LOCK:
        tracked = _PROCS.pop(profile_id, None)
    if tracked is None:
        return False
    proc, log_fp = tracked
    try:
        if proc.poll() is None:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
        return True
    finally:
        try:
            log_fp.close()
        except Exception:
            pass
