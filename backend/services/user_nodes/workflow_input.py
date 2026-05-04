from __future__ import annotations

from .record import UserNodeRecord
from .workflow_bindings import bind_inputs


def build_workflow_request(conn, node: UserNodeRecord, scope: dict | None, config: dict) -> dict:
    return {
        "context": {"unit_system": _unit_system(conn), "source": "workflow"},
        "inputs": bind_inputs(conn, node, scope),
        "params": _params(node, config),
        "timeout_seconds": float(config.get("timeout_seconds") or 10.0),
    }


def _params(node: UserNodeRecord, config: dict) -> dict:
    defaults = {item.id.strip(): item.default for item in node.params}
    overrides = config.get("params") if isinstance(config.get("params"), dict) else {}
    method = config.get("method")
    if isinstance(method, str) and method:
        defaults.setdefault("method", method)
    return {**defaults, **{str(k).strip(): v for k, v in overrides.items()}}


def _unit_system(conn) -> str:
    row = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    return str(row[0]) if row else "m"
