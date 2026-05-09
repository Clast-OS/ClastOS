from __future__ import annotations

import io
import importlib.util
import json
import sys
import traceback
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from typing import Any

_loaded: dict[tuple[str, str], tuple[int, Any]] = {}

class _Bindings(dict):
    def __init__(self, kind: str, values: dict[str, Any]):
        super().__init__({str(k).strip(): v for k, v in values.items()})
        self._kind = kind

    def __missing__(self, key: object):
        names = ", ".join(sorted(str(item) for item in self)) or "none"
        raise KeyError(
            f"User node requested missing {self._kind} `{key}`. "
            f"Available {self._kind}s: {names}. Check the node contract ids."
        )

def main() -> int:
    if len(sys.argv) > 1 and sys.argv[1] == "--server":
        return _serve(Path(sys.argv[2]), sys.argv[3])
    module_path, entry = sys.argv[1], sys.argv[2]
    _write(_invoke(Path(module_path), entry, json.loads(sys.stdin.read())))
    return 0

def _serve(module_path: Path, entry: str) -> int:
    for line in sys.stdin:
        text = line.strip()
        if not text:
            continue
        _write(_invoke(module_path, entry, json.loads(text)), newline=True)
    return 0

def _invoke(module_path: Path, entry: str, payload: dict[str, Any]) -> dict[str, Any]:
    stdout = io.StringIO()
    stderr = io.StringIO()
    try:
        with redirect_stdout(stdout), redirect_stderr(stderr):
            if payload.get("__worker_command") == "warm":
                _load_func(module_path, entry)
                return {"status": "done", "outputs": {"warmed": True}, "console": _console(stdout, stderr)}
            result = _call(module_path, entry, payload)
        return {
            "status": "done",
            "outputs": _jsonable(result),
            "console": _console(stdout, stderr),
        }
    except Exception:
        return {
            "status": "error",
            "console": _console(stdout, stderr),
            "traceback": traceback.format_exc(),
        }

def _call(path: Path, entry: str, payload: dict[str, Any]) -> Any:
    func = _load_func(path, entry)
    return func(
        payload.get("context", {}),
        _Bindings("input", payload.get("inputs", {})),
        _Bindings("param", payload.get("params", {})),
    )

def _load_func(path: Path, entry: str):
    resolved = path.resolve()
    stamp = resolved.stat().st_mtime_ns
    key = (str(resolved), entry)
    cached = _loaded.get(key)
    if cached and cached[0] == stamp:
        return cached[1]
    spec = importlib.util.spec_from_file_location(f"clastos_user_node_{abs(hash((key, stamp)))}", str(resolved))
    if spec is None or spec.loader is None:
        raise RuntimeError("Could not load user node module.")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    func = getattr(module, entry)
    _loaded[key] = (stamp, func)
    return func

def _jsonable(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(k): _jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_jsonable(item) for item in value]
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    if hasattr(value, "tolist"):
        return _jsonable(value.tolist())
    if hasattr(value, "item"):
        return _jsonable(value.item())
    return str(value)

def _console(stdout: io.StringIO, stderr: io.StringIO) -> str | None:
    text = "\n".join(part.strip() for part in (stdout.getvalue(), stderr.getvalue()) if part.strip())
    return text or None

def _write(payload: dict[str, Any], newline: bool = False) -> None:
    sys.__stdout__.write(json.dumps(payload))
    if newline:
        sys.__stdout__.write("\n")
    sys.__stdout__.flush()

if __name__ == "__main__":
    raise SystemExit(main())
