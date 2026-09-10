from __future__ import annotations

import atexit
import json
import select
import subprocess
import sys
from pathlib import Path
from threading import Lock
from typing import Any

WORKER = Path(__file__).with_name("worker.py")
_workers: dict[tuple[str, str], "_WorkerClient"] = {}
_workers_lock = Lock()


class _WorkerClient:
    def __init__(self, python_path: str, entry: str):
        self.entry = entry
        self.python_path = str(Path(python_path).resolve())
        self._cwd = str(Path(self.python_path).parent)
        self._lock = Lock()
        self._proc: subprocess.Popen[str] | None = None

    def run(self, payload: dict[str, Any], timeout_seconds: float) -> dict[str, Any]:
        with self._lock:
            for _ in range(2):
                proc = self._ensure_proc()
                try:
                    proc.stdin.write(json.dumps(payload) + "\n")
                    proc.stdin.flush()
                except BrokenPipeError:
                    self.close()
                    continue
                line, timed_out = self._read_line(proc, timeout_seconds)
                if timed_out:
                    # Kill the runaway worker: without this it keeps executing
                    # user code indefinitely and poisons the reused slot.
                    # Do NOT retry — the payload may already have side effects.
                    self.close()
                    return {"status": "error", "traceback": f"User node timed out after {timeout_seconds} seconds."}
                if line is None:
                    self.close()
                    continue
                return json.loads(line)
            return {"status": "error", "traceback": "User node worker exited unexpectedly."}

    def close(self) -> None:
        proc = self._proc
        self._proc = None
        if proc is None:
            return
        proc.terminate()
        try:
            proc.wait(timeout=0.2)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait(timeout=0.2)

    def _ensure_proc(self) -> subprocess.Popen[str]:
        if self._proc is None or self._proc.poll() is not None:
            self._proc = subprocess.Popen(
                [sys.executable, str(WORKER), "--server", self.python_path, self.entry],
                text=True,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                cwd=self._cwd,
                bufsize=1,
            )
        return self._proc

    def _read_line(self, proc: subprocess.Popen[str], timeout_seconds: float) -> tuple[str | None, bool]:
        stream = proc.stdout
        if stream is None:
            return None, False
        ready, _, _ = select.select([stream], [], [], timeout_seconds)
        if not ready:
            return None, True
        line = stream.readline()
        return (line.strip() or None), False


def run_python(
    python_path: str,
    entry: str,
    payload: dict[str, Any],
    timeout_seconds: float,
) -> dict[str, Any]:
    return _get_worker(python_path, entry).run(payload, timeout_seconds)


def warm_python(
    python_path: str,
    entry: str,
    timeout_seconds: float = 2.0,
) -> dict[str, Any]:
    return _get_worker(python_path, entry).run({"__worker_command": "warm"}, timeout_seconds)


def close_python_workers() -> None:
    with _workers_lock:
        workers = list(_workers.values())
        _workers.clear()
    for worker in workers:
        worker.close()


def _get_worker(python_path: str, entry: str) -> _WorkerClient:
    key = (str(Path(python_path).resolve()), entry)
    with _workers_lock:
        worker = _workers.get(key)
        if worker is None:
            worker = _WorkerClient(*key)
            _workers[key] = worker
        return worker


atexit.register(close_python_workers)
