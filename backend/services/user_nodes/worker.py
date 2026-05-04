from __future__ import annotations

import importlib.util
import json
import sys
import traceback
from pathlib import Path
from typing import Any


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
    module_path, entry = sys.argv[1], sys.argv[2]
    payload = json.loads(sys.stdin.read())
    try:
        result = _call(Path(module_path), entry, payload)
        print(json.dumps({"status": "done", "outputs": _jsonable(result)}))
    except Exception:
        print(json.dumps({"status": "error", "traceback": traceback.format_exc()}))
    return 0


def _call(path: Path, entry: str, payload: dict[str, Any]) -> Any:
    spec = importlib.util.spec_from_file_location("clastos_user_node", str(path))
    if spec is None or spec.loader is None:
        raise RuntimeError("Could not load user node module.")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    func = getattr(module, entry)
    return func(
        payload.get("context", {}),
        _Bindings("input", payload.get("inputs", {})),
        _Bindings("param", payload.get("params", {})),
    )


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


if __name__ == "__main__":
    raise SystemExit(main())
