from services.agent_context import agent_context_service
from services.zones import apply_ops, get_dataset


def build_zone_create_result(ctx, connection, dataset: dict, well_id: str, well_name: str) -> dict:
    slot = next((item for item in dataset.get("slots", []) if item.get("parent_slot_id") is None), None)
    if slot and not slot.get("zone_name"):
        apply_ops(connection, dataset["id"], [{"op": "rename", "slot_id": slot["id"], "zone_name": "Zone 1"}], int(dataset.get("seq") or 0), "agent")
        dataset = get_dataset(connection, dataset["id"])
    snapshot = agent_context_service.get_for_project(ctx.deps.project_id)
    active = snapshot.active_hierarchy if snapshot else None
    return {
        "status": "success",
        **dataset,
        "ui_action": True,
        "action": "sync_zone_dataset",
        "params": {
            "canvas_id": active.canvas_id if active else None,
            "dataset_id": dataset["id"],
            "dataset_name": dataset["name"],
            "well_id": well_id,
            "well_name": well_name,
            "envelope_top_md": dataset.get("envelope_top_md"),
            "envelope_base_md": dataset.get("envelope_base_md"),
        },
    }
