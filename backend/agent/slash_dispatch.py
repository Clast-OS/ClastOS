from __future__ import annotations

from agent.sop_execution_summary import execution_summary_from_payload
from database.project_entities import get_wells_with_datasets
from services.sops import execute_sop_plan, resolve_sop
from services.user_nodes.capabilities import list_capabilities


def dispatch_slash(conn, message: str) -> dict:
    command = message.strip()
    if resolve_sop(command):
        result = execute_sop_plan(conn, command, True)
        return _tool("execute_sop_plan", result, execution_summary_from_payload(result) or "SOP complete.")
    lowered = command.lower()
    if lowered == "/wells":
        wells = get_wells_with_datasets(conn)
        return _plain("list_wells", {"wells": wells}, _wells_text(wells))
    if lowered == "/datasets":
        wells = get_wells_with_datasets(conn)
        return _plain("list_datasets", {"wells": wells}, _datasets_text(wells))
    if lowered == "/nodes":
        nodes = list_capabilities()
        return _plain("list_user_node_capabilities", {"capabilities": nodes}, _nodes_text(nodes))
    if lowered.startswith("/well "):
        return _well(conn, command[6:].strip())
    if lowered.startswith("/dataset "):
        return _dataset(conn, command[9:].strip())
    if lowered.startswith("/node "):
        return _node(command[6:].strip())
    return {"status": "not_found", "assistant": f"I do not recognize `{command}` yet.", "tool_name": None}


def _tool(name: str, result: dict, assistant: str) -> dict:
    return {"status": "done", "tool_name": name, "tool_result": result, "assistant": assistant}


def _plain(name: str, result: dict, assistant: str) -> dict:
    return {"status": "done", "tool_name": name, "tool_result": result, "assistant": assistant}


def _wells_text(wells: list[dict]) -> str:
    names = ", ".join(str(w["well_name"]) for w in wells[:8])
    tail = "" if len(wells) <= 8 else f", and {len(wells) - 8} more"
    return f"I found {len(wells)} well{'' if len(wells) == 1 else 's'}: {names}{tail}."


def _datasets_text(wells: list[dict]) -> str:
    count = sum(len(w.get("datasets", [])) for w in wells)
    return f"I found {count} dataset{'' if count == 1 else 's'} across {len(wells)} wells."


def _nodes_text(nodes: list[dict]) -> str:
    names = ", ".join(str(n.get("name") or n["node_id"]) for n in nodes[:6])
    return f"I found {len(nodes)} active node command{'' if len(nodes) == 1 else 's'}: {names}."


def _well(conn, name: str) -> dict:
    wells = get_wells_with_datasets(conn)
    well = next((w for w in wells if str(w["well_name"]).lower() == name.lower()), None)
    if not well:
        return {"status": "not_found", "assistant": f"I could not find a well named `{name}`.", "tool_name": None}
    return _plain("read_well", {"well": well}, f"{well['well_name']} has {well['curve_count']} curves in {len(well.get('datasets', []))} datasets.")


def _dataset(conn, name: str) -> dict:
    for well in get_wells_with_datasets(conn):
        for dataset in well.get("datasets", []):
            if str(dataset["name"]).lower() == name.lower():
                text = f"{dataset['name']} belongs to {well['well_name']} and contains {len(dataset.get('curves', []))} curves."
                return _plain("read_dataset", {"dataset": dataset, "well": well}, text)
    return {"status": "not_found", "assistant": f"I could not find a dataset named `{name}`.", "tool_name": None}


def _node(node_id: str) -> dict:
    node = next((n for n in list_capabilities() if n["node_id"].lower() == node_id.lower()), None)
    if not node:
        return {"status": "not_found", "assistant": f"I could not find a node named `{node_id}`.", "tool_name": None}
    return _plain("read_node", {"capability": node}, f"{node.get('name') or node_id} is available as a user node.")
