from __future__ import annotations

from services.sops import list_sops
from services.skills import list_skills
from services.user_nodes.capabilities import list_capabilities
from ontology import resolve_project_id
from ontology.views import inventory_wells


def command_index(conn) -> list[dict]:
    rows = _builtins()
    rows.extend(_sops())
    rows.extend(_skills())
    rows.extend(_nodes())
    rows.extend(_project_objects(conn))
    return sorted(rows, key=lambda item: (item["type"], item["trigger"].lower()))


def _builtins() -> list[dict]:
    return [
        _cmd("/wells", "Object", "List wells in the active project"),
        _cmd("/datasets", "Object", "List datasets in the active project"),
        _cmd("/nodes", "Node", "List active user-node capabilities"),
    ]


def _sops() -> list[dict]:
    rows, seen = [], set()
    for sop in list_sops():
        desc = str(sop.get("intent") or sop.get("id") or "Run SOP").replace("_", " ")
        for value in [sop.get("id"), *sop.get("aliases", [])]:
            trigger = _slash(value)
            if trigger and trigger.lower() not in seen:
                seen.add(trigger.lower())
                rows.append(_cmd(trigger, "SOP", desc))
    return rows


def _nodes() -> list[dict]:
    return [
        _cmd(f"/node {item['node_id']}", "Node", str(item.get("name") or item["node_id"]))
        for item in list_capabilities()
    ]


def _skills() -> list[dict]:
    return [
        _cmd(f"/skill {item['id']}", "Skill", str(item.get("name") or item["id"]))
        for item in list_skills()
    ]


def _project_objects(conn) -> list[dict]:
    rows = []
    for well in inventory_wells(conn, resolve_project_id(conn)):
        rows.append(_cmd(f"/well {well['well_name']}", "Well", f"{well['curve_count']} curves"))
        for dataset in well.get("datasets", []):
            rows.append(_cmd(
                f"/dataset {dataset['name']}",
                "Dataset",
                f"{well['well_name']} - {dataset.get('dataset_type', 'dataset')}",
            ))
    return rows


def _cmd(trigger: str, kind: str, desc: str) -> dict:
    return {"trigger": trigger, "type": kind, "desc": desc}


def _slash(value) -> str:
    text = str(value or "").strip()
    if not text:
        return ""
    return text if text.startswith("/") else f"/{text}"
