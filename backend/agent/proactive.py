from typing import Any

_SUGGESTIONS: dict[str, str] = {
    "list_wells": "To explore further, ask about a specific well's curves or datasets.",
    "list_datasets": "Need to see the curves in a dataset or compute a property?",
    "list_curves": "I can read curve data, compute petrophysical properties, or create a crossplot.",
    "read_curve_data": "Would you like to compute VShale, porosity, or create a crossplot with this data?",
    "list_sops": "Would you like me to preview or execute a specific SOP?",
    "preview_sop_plan": "To execute this plan, say 'run it' or approve the changes.",
    "execute_sop_plan": "Need me to visualize the results or compute additional properties?",
    "calculate_vshale": "I can also compute porosity, saturation, or permeability if needed.",
    "resolve_columns": "Would you like to learn this alias permanently?",
    "list_canvases": "Need to create a new canvas or update an existing one?",
    "create_canvas": "What would you like to add to the canvas?",
    "update_canvas": "Anything else to change on the canvas?",
    "open_project": "The project is open. Try listing wells or exploring curves.",
}


def build_checkpoint(tool_results: list[tuple[str, Any]]) -> dict | None:
    if not tool_results or len(tool_results) < 2:
        return None
    entries = [{"tool": n, "status": _status(v)} for n, v in tool_results]
    return {"tools": entries, "count": len(entries)}


def suggest_next(tool_results: list[tuple[str, Any]]) -> str | None:
    if not tool_results:
        return None
    last_name, last_value = tool_results[-1]
    if _status(last_value) in ("blocked", "error", "rejected"):
        return None
    return _SUGGESTIONS.get(last_name)


def _status(value: Any) -> str:
    if isinstance(value, dict):
        return value.get("status", "ok")
    if hasattr(value, "status"):
        return str(value.status)
    return "ok"
