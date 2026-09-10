from __future__ import annotations

import json
from pathlib import Path


def list_user_node_caps() -> list[dict]:
    try:
        from database.connection_project import get_active_project
        paths: list[Path] = [Path.home() / "ClastOS" / "UserNodes"]
        p = get_active_project().get("project_path")
        if p: paths.append(Path(p) / "UserNodes")
        caps: list[dict] = []
        seen: set[str] = set()
        for root in paths:
            if not root.exists(): continue
            for f in sorted(root.rglob("*.node.json")):
                try:
                    data = json.loads(f.read_text(encoding="utf-8"))
                    nid = data.get("id", "")
                    if not nid or nid in seen: continue
                    seen.add(nid)
                    inputs = data.get("inputs") or []
                    measurements = sorted(set(m for i in inputs for m in (i.get("requirements", {}).get("measurements") or [])))
                    curves = sorted(set(c for i in inputs for c in (i.get("requirements", {}).get("curve_names") or [])))
                    params = [(p.get("id", ""), p.get("label", ""), p.get("type", "")) for p in (data.get("params") or [])]
                    caps.append({"id": nid, "name": data.get("name", nid), "inputs": measurements + curves, "params": params})
                except Exception:
                    continue
        return caps
    except Exception:
        return []
