from __future__ import annotations

from agent.slash_parse import extract_slash_command
from agent.sop_execution_summary import execution_summary_from_payload
from agent.tool_summaries import datasets_summary, nodes_summary, wells_summary
from ontology import resolve_project_id
from ontology.views import inventory_wells
from services.sops import execute_sop_plan, resolve_sop
from services.user_nodes.capabilities import list_capabilities


def dispatch_slash(conn, message: str) -> dict:
    command = extract_slash_command(conn, message)
    sop = resolve_sop(command)
    if sop:
        if sop.get("allowed_nodes"):
            # An SOP with node steps can write to the project. Running it here
            # would sidestep the deferred-approval queue that `execute_sop_plan`
            # goes through as a tool, so hand it back to the model instead and
            # let approval happen the normal way.
            return {
                "status": "needs_agent",
                "tool_name": None,
                "assistant": (
                    f"`{command}` needs approval before it writes to the project. "
                    "Reviewing the plan with you first."
                ),
            }
        result = execute_sop_plan(conn, command, True)
        return _tool("execute_sop_plan", result, execution_summary_from_payload(result) or "SOP complete.")
    lowered = command.lower()
    wells = inventory_wells(conn, resolve_project_id(conn))
    if lowered == "/wells":
        return _plain("list_wells", {"wells": wells}, wells_summary(wells))
    if lowered == "/datasets":
        return _plain("list_datasets", {"wells": wells}, datasets_summary({"wells": wells}))
    if lowered == "/nodes":
        nodes = list_capabilities()
        result = {"capabilities": nodes}
        return _plain("list_user_node_capabilities", result, nodes_summary(nodes))
    if lowered.startswith("/well "):
        return _well(wells, command[6:].strip())
    if lowered.startswith("/dataset "):
        return _dataset(wells, command[9:].strip())
    if lowered.startswith("/node "):
        return _node(command[6:].strip())
    return {"status": "not_found", "assistant": f"I do not recognize `{command}` yet.", "tool_name": None}


def _tool(name: str, result: dict, assistant: str) -> dict:
    return {"status": "done", "tool_name": name, "tool_result": result, "assistant": assistant}


def _plain(name: str, result: dict, assistant: str) -> dict:
    return {"status": "done", "tool_name": name, "tool_result": result, "assistant": assistant}


def _well(wells: list, name: str) -> dict:
    well = next((w for w in wells if str(w["well_name"]).lower() == name.lower()), None)
    if not well:
        return {"status": "not_found", "assistant": f"I could not find a well named `{name}`.", "tool_name": None}
    return _plain("read_well", {"well": well}, f"{well['well_name']} has {well['curve_count']} curves in {len(well.get('datasets', []))} datasets.")


def _dataset(wells: list, name: str) -> dict:
    for well in wells:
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
