from __future__ import annotations

from .record import UserNodeRecord


def build_workflow_request(conn, node: UserNodeRecord, scope: dict | None, config: dict) -> dict:
    return {
        "context": {"unit_system": _unit_system(conn), "source": "workflow"},
        "inputs": _inputs(conn, node, scope),
        "params": _params(node, config),
        "timeout_seconds": float(config.get("timeout_seconds") or 10.0),
    }


def _inputs(conn, node: UserNodeRecord, scope: dict | None) -> dict:
    curve_input = next((item for item in node.inputs if item.type == "Curve"), None)
    if curve_input is None:
        return {}
    row = _scope_row(scope)
    if row is None:
        raise ValueError("User node workflow execution requires one scoped curve.")
    depths, values, flags = _curve_data(conn, row["curve_id"])
    return {
        curve_input.id: {
            **row,
            "depth": depths,
            "values": values,
            "quality_flags": flags,
        }
    }


def _scope_row(scope: dict | None) -> dict | None:
    if not isinstance(scope, dict):
        return None
    resolved = scope.get("resolved")
    if isinstance(resolved, list):
        if len(resolved) != 1:
            raise ValueError("User node workflow execution requires exactly one scoped curve.")
        return resolved[0] if isinstance(resolved[0], dict) else None
    return scope if "curve_id" in scope else None


def _curve_data(conn, curve_id: str) -> tuple[list[float], list[float], list[int]]:
    rows = conn.execute(
        "SELECT depth, value, quality_flag FROM curve_data WHERE curve_id = ? ORDER BY depth",
        [curve_id],
    ).fetchall()
    return ([float(r[0]) for r in rows], [float(r[1]) for r in rows], [int(r[2]) for r in rows])


def _params(node: UserNodeRecord, config: dict) -> dict:
    defaults = {item.id: item.default for item in node.params}
    overrides = config.get("params") if isinstance(config.get("params"), dict) else {}
    return {**defaults, **overrides}


def _unit_system(conn) -> str:
    row = conn.execute("SELECT unit_system FROM projects LIMIT 1").fetchone()
    return str(row[0]) if row else "m"
