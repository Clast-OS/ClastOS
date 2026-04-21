from __future__ import annotations

import json
from typing import Any

from workflow import get_manifest, run_store, run_workflow
from workflow.spec import WorkflowSpec

from database.audit import log_action
from database.auth_service import get_or_create_user
from database.connection import get_db
from database.connection_project import get_active_project, set_active_project
from database.project_entities import (
    get_current_user, get_project_id_and_name,
    soft_delete_well, hard_delete_dataset, hard_delete_curve,
)
from database.project_metadata import (
    discover_projects, get_project_metadata,
    open_project as db_open_project,
)
from database.project_service import get_wells_with_datasets
from services.canvas_service import (
    create_canvas_record, delete_canvas_record,
    get_canvas_by_id, get_canvases_for_project, update_canvas_record,
)
from services.curve_data import get_curve_data_by_id, get_well_depth_range
from services.curve_metadata import get_curves_for_well
from services.curve_service import (
    get_auto_layout_service, get_display_defaults_service,
    get_pwls_status_service, sync_pwls_service,
)
from services.measurement_resolver import learn_alias, resolve_columns
from services.petrophysics_operator import calculate_vshale
from services.scope_oracle import build_universe
from services.zones import (
    apply_ops, create_dataset as zone_create_dataset,
    delete_dataset as zone_delete_dataset,
    get_dataset as zone_get_dataset,
    get_journal as zone_get_journal,
    list_datasets as zone_list_datasets,
    patch_dataset as zone_patch_dataset,
    undo_last as zone_undo_last,
)
import vault.vault as vault_module


def _project_id() -> str:
    return get_active_project().get("project_id") or ""


def _conn():
    return get_db.get_connection()


def _current_user(conn) -> tuple:
    return get_current_user(conn) or ("SYSTEM", "SYSTEM")


def _audit(conn, user: tuple, action_type: str, obj_type: str, obj_id: str, obj_name: str,
           description: str, before: Any = None, after: Any = None) -> None:
    log_action(
        conn,
        user_id=user[0], username=user[1],
        action_type=action_type, object_type=obj_type,
        object_id=obj_id, object_name=obj_name,
        description=description, before_value=before, after_value=after,
        agent_action=True, agent_confidence=1.0,
    )


def _preview_spec(arguments: dict) -> WorkflowSpec:
    spec = WorkflowSpec.model_validate(_workflow_spec_data(arguments))
    for node in spec.nodes:
        node.config.pop("writeEnabled", None)
    return spec


def _workflow_spec_data(arguments: dict) -> Any:
    raw = arguments.get("spec", arguments)
    while isinstance(raw, str):
        try:
            raw = json.loads(raw)
        except json.JSONDecodeError as exc:
            raise ValueError(
                "spec must be a native dict object in the tool call, not a JSON-encoded string. "
                "Do not serialize spec to JSON — pass it directly as a nested object. "
                f"(Parse error: {exc})"
            ) from exc
    return raw


def _scope_requirement(arguments: dict) -> tuple[dict[str, str] | None, bool]:
    axis = arguments.get("axis")
    value = arguments.get("value")
    inferred = False
    if axis is None and value is None:
        axis = "measurement"
        value = "gamma_ray"
        inferred = True
    if not axis or not value:
        return None, inferred
    if axis not in ("measurement", "mnemonic"):
        raise ValueError("scope_oracle axis must be 'measurement' or 'mnemonic'")
    return {"axis": axis, "value": value}, inferred


def _name_check(val: Any, max_len: int = 128) -> str | None:
    s = (val or "").strip()
    if not s:
        return "name is required"
    if len(s) > max_len:
        return f"name too long (max {max_len} chars)"
    return None


# ── Dispatcher ────────────────────────────────────────────────────────────────

def execute_tool(name: str, arguments: dict) -> dict:  # noqa: C901 (acceptable size)
    conn = _conn()

    # ── Context ───────────────────────────────────────────────────────────────

    if name == "get_app_context":
        return {"project": get_active_project(), "user": get_or_create_user(conn)}

    if name == "get_current_user":
        user = _current_user(conn)
        return {"user_id": user[0], "username": user[1]}

    if name == "list_projects":
        return {"projects": discover_projects(arguments.get("path", ""))}

    if name == "open_project":
        project_path = arguments.get("project_path", "")
        meta = db_open_project(project_path)
        project = get_project_id_and_name(_conn())
        if project:
            set_active_project(project[0], project_path, project[1])
        user = _current_user(conn)
        _audit(conn, user, "open", "project", project_path, project_path,
               f"Agent opened project: {project_path}")
        return {"status": "success", "project": meta}

    if name == "close_project":
        get_db.close()
        get_db.initialize(":memory:")
        return {"status": "success"}

    if name == "read_project_metadata":
        path = arguments.get("path", "")
        meta = get_project_metadata(path)
        return {"metadata": meta}

    # ── Wells, datasets, curves ───────────────────────────────────────────────

    if name == "list_wells":
        return {"wells": get_wells_with_datasets(conn)}

    if name == "list_datasets":
        wells = get_wells_with_datasets(conn)
        for well in wells:
            if well["well_id"] == arguments.get("well_id"):
                return {"datasets": well["datasets"]}
        return {"datasets": []}

    if name == "list_curves":
        curves = get_curves_for_well(conn, arguments.get("well_id", ""))
        return {"curves": [c.model_dump() for c in curves]}

    if name == "list_measurements":
        rows = conn.execute(
            "SELECT internal_code, pwls_name FROM measurement_pwls_map ORDER BY internal_code"
        ).fetchall()
        return {"measurements": [{"measurement": r[0], "pwls_name": r[1]} for r in rows]}

    if name == "delete_well":
        well_id = arguments.get("well_id", "")
        well_row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        if well_row is None:
            return {"status": "error", "message": "Well not found"}
        well_name = well_row[0]
        soft_delete_well(conn, well_id)
        user = _current_user(conn)
        _audit(conn, user, "delete", "well", well_id, well_name,
               f"Agent deleted well '{well_name}'")
        return {"status": "success", "well_id": well_id, "well_name": well_name}

    if name == "delete_dataset":
        dataset_id = arguments.get("dataset_id", "")
        row = conn.execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Dataset not found"}
        ds_name = row[0]
        hard_delete_dataset(conn, dataset_id)
        user = _current_user(conn)
        _audit(conn, user, "delete", "dataset", dataset_id, ds_name,
               f"Agent deleted dataset '{ds_name}'")
        return {"status": "success", "dataset_id": dataset_id, "dataset_name": ds_name}

    if name == "delete_curve":
        curve_id = arguments.get("curve_id", "")
        row = conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Curve not found"}
        curve_name = row[0]
        hard_delete_curve(conn, curve_id)
        user = _current_user(conn)
        _audit(conn, user, "delete", "curve", curve_id, curve_name,
               f"Agent deleted curve '{curve_name}'")
        return {"status": "success", "curve_id": curve_id, "curve_name": curve_name}

    # ── Curve data & display ──────────────────────────────────────────────────

    if name == "read_curve_data":
        curve_id = arguments.get("curve_id", "")
        depth_from = arguments.get("depth_from")
        depth_to = arguments.get("depth_to")
        max_points = arguments.get("max_points", 1000)
        with get_db.locked_connection() as _:
            result = get_curve_data_by_id(conn, curve_id, depth_from, depth_to, max_points)
        return result if isinstance(result, dict) else result.__dict__

    if name == "get_well_depth_range":
        with get_db.locked_connection() as _:
            result = get_well_depth_range(conn, arguments.get("well_id", ""))
        return result if isinstance(result, dict) else result.__dict__

    if name == "get_curve_display_defaults":
        result = get_display_defaults_service(
            conn,
            arguments.get("curve_name", ""),
            arguments.get("existing_colors") or [],
        )
        return result

    if name == "get_well_auto_layout":
        result = get_auto_layout_service(conn, arguments.get("well_id", ""))
        return result

    if name == "get_pwls_status":
        with get_db.locked_connection() as c:
            result = get_pwls_status_service(c)
        return result

    if name == "sync_pwls":
        with get_db.locked_connection() as c:
            result = sync_pwls_service(c)
        user = _current_user(conn)
        _audit(conn, user, "sync", "pwls", _project_id(), "PWLS sync",
               "Agent triggered PWLS sync")
        return result

    # ── Scope & workflow ──────────────────────────────────────────────────────

    if name == "scope_oracle":
        requirement, inferred = _scope_requirement(arguments)
        if requirement is None:
            return {
                "status": "error",
                "message": "scope_oracle requires both 'axis' and 'value'",
                "expected": {"axis": "measurement|mnemonic", "value": "gamma_ray or GR"},
                "tool": name,
            }
        universe = build_universe(conn, _project_id(), requirement)
        # Attach a ready-to-use scope node config so the agent can pass it
        # directly into the scope node without manually extracting IDs.
        well_ids = [w["well_id"] for w in universe.get("wells", []) if w.get("satisfies_requirement")]
        curve_names = [g["curve_name"] for g in universe.get("curve_groups", []) if g.get("satisfies_requirement")]
        if well_ids and curve_names:
            universe["scope_node_config"] = {
                "selection": {
                    "well_ids": well_ids,
                    "curve_name_filter": curve_names,
                    "interval": {"mode": "full_dataset"},
                },
                "requirement": requirement,
            }
        else:
            universe["scope_node_config"] = None
        if inferred:
            universe["requirement_inferred"] = True
        return universe

    if name == "get_workflow_manifest":
        return {"nodes": get_manifest()}

    if name == "get_workflow_run":
        record = run_store.get(arguments.get("run_id", ""))
        return {"run": None, "found": False} if record is None else {"run": record.model_dump(mode="json"), "found": True}

    if name == "set_scope_selection":
        return {"status": "stored", "selection": arguments.get("selection"), "requirement": arguments.get("requirement")}

    if name == "get_scope_output":
        record = run_store.get(arguments.get("run_id", ""))
        if record is None:
            return {"found": False, "scope": None}
        scope_node = next((n for n in record.nodes if n.type == "scope"), None)
        if scope_node is None:
            return {"found": True, "scope": None, "message": "No scope node in this run"}
        return {"found": True, "scope": scope_node.outputs}

    if name == "preview_workflow":
        spec = _preview_spec(arguments)
        with get_db.locked_connection() as locked:
            record = run_store.put(run_workflow(locked, spec))
        return record.model_dump(mode="json")

    if name == "commit_workflow":
        spec = WorkflowSpec.model_validate(_workflow_spec_data(arguments))
        with get_db.locked_connection() as locked:
            record = run_store.put(run_workflow(locked, spec))
        user = _current_user(conn)
        _audit(conn, user, "agent_workflow", "workflow", record.run_id, "agent_workflow",
               f"Agent committed workflow run {record.run_id}")
        return record.model_dump(mode="json")

    if name == "calculate_vshale":
        with get_db.locked_connection() as locked:
            summary = calculate_vshale(locked, _project_id(), arguments)
        user = _current_user(conn)
        _audit(conn, user, "agent_operator", "petrophysics", summary.run_id, "calculate_vshale",
               f"Agent ran Vshale operator for {summary.wells_processed} wells")
        return summary.model_dump(mode="json")

    # ── Zones ─────────────────────────────────────────────────────────────────

    if name == "list_zone_datasets":
        well_id = arguments.get("well_id", "")
        return {"zone_datasets": zone_list_datasets(conn, well_id)}

    if name == "get_zone_dataset":
        dataset_id = arguments.get("dataset_id", "")
        try:
            return zone_get_dataset(conn, dataset_id)
        except KeyError:
            return {"status": "error", "message": "Zone dataset not found"}

    if name == "create_zone_dataset":
        well_id = arguments.get("well_id", "")
        name_ = (arguments.get("name") or "").strip()
        err = _name_check(name_)
        if err:
            return {"status": "error", "message": err}
        kind = arguments.get("kind", "zonation")
        result = zone_create_dataset(
            conn, well_id, name_, kind,
            arguments.get("envelope_top_md"),
            arguments.get("envelope_base_md"),
            arguments.get("description"),
        )
        user = _current_user(conn)
        _audit(conn, user, "create", "zone_dataset", str(result.get("id", "")), name_,
               f"Agent created zone dataset '{name_}' for well {well_id}")
        return {"status": "success", **result}

    if name == "patch_zone_dataset":
        dataset_id = arguments.get("dataset_id", "")
        kwargs = {k: v for k, v in arguments.items() if k != "dataset_id" and v is not None}
        try:
            result = zone_patch_dataset(conn, dataset_id, **kwargs)
        except KeyError:
            return {"status": "error", "message": "Zone dataset not found"}
        user = _current_user(conn)
        _audit(conn, user, "update", "zone_dataset", dataset_id, kwargs.get("name", ""),
               f"Agent patched zone dataset {dataset_id}")
        return {"status": "success", **result}

    if name == "delete_zone_dataset":
        dataset_id = arguments.get("dataset_id", "")
        try:
            zone_delete_dataset(conn, dataset_id)
        except Exception as exc:
            return {"status": "error", "message": str(exc)}
        user = _current_user(conn)
        _audit(conn, user, "delete", "zone_dataset", dataset_id, "",
               f"Agent deleted zone dataset {dataset_id}")
        return {"status": "success", "dataset_id": dataset_id}

    if name == "edit_zones":
        dataset_id = arguments.get("dataset_id", "")
        ops = arguments.get("ops") or []
        base_seq = arguments.get("base_seq", 0)
        actor = arguments.get("actor", "agent")
        result = apply_ops(conn, dataset_id, ops, base_seq, actor)
        user = _current_user(conn)
        _audit(conn, user, "edit", "zone_dataset", dataset_id, "",
               f"Agent applied {len(ops)} zone ops to dataset {dataset_id}")
        return result

    if name == "undo_zone_edit":
        dataset_id = arguments.get("dataset_id", "")
        actor = arguments.get("actor", "agent")
        result = zone_undo_last(conn, dataset_id, actor)
        user = _current_user(conn)
        _audit(conn, user, "undo", "zone_dataset", dataset_id, "",
               f"Agent undid last zone edit in dataset {dataset_id}")
        return result

    if name == "get_zone_journal":
        dataset_id = arguments.get("dataset_id", "")
        limit = arguments.get("limit", 50)
        offset = arguments.get("offset", 0)
        return {"journal": zone_get_journal(conn, dataset_id, limit, offset)}

    # ── Vault ─────────────────────────────────────────────────────────────────

    if name == "store_vault_file":
        active = get_active_project()
        project_path = active.get("project_path", "")
        if not project_path:
            return {"status": "error", "message": "No project is open"}
        source = arguments.get("source_file_path", "")
        well_id = arguments.get("well_id")
        result = vault_module.store_file(project_path, source, "agent", well_id)
        user = _current_user(conn)
        _audit(conn, user, "store", "vault_file", result.get("file_id", ""), source,
               f"Agent stored vault file: {source}")
        return result

    if name == "verify_vault_file":
        active = get_active_project()
        project_path = active.get("project_path", "")
        file_id = arguments.get("file_id", "")
        matches = vault_module.verify_file(project_path, file_id)
        return {"file_id": file_id, "is_verified": matches}

    if name == "list_vault_files":
        return {"files": vault_module.list_vault_files()}

    # ── Loading / import ──────────────────────────────────────────────────────

    if name == "analyze_las":
        import uuid as _uuid
        from services.las_parser_service import parse_las_file
        from vault.vault import get_file_path
        active = get_active_project()
        project_path = active.get("project_path", "")
        vault_file_path = arguments.get("vault_file_path", "")
        full_path = get_file_path(project_path, vault_file_path)
        result = parse_las_file(full_path, preview_only=True)
        return {"job_id": str(_uuid.uuid4()), "parser_result": result, "vault_file_path": vault_file_path}

    if name == "commit_import":
        from api.import_commit import _commit_import_inner
        result = _commit_import_inner(conn, arguments)
        user = _current_user(conn)
        _audit(conn, user, "import", "dataset", "", arguments.get("file_name", ""),
               f"Agent committed import: {arguments.get('file_name', '')}")
        return result

    # ── Inventory ─────────────────────────────────────────────────────────────

    if name == "get_project_inventory":
        def _count(sql: str) -> int:
            try:
                r = conn.execute(sql).fetchone()
                return int(r[0]) if r and r[0] is not None else 0
            except Exception:
                return 0
        return {
            "wells": _count("SELECT COUNT(*) FROM wells"),
            "datasets": _count("SELECT COUNT(*) FROM datasets"),
            "curves": _count("SELECT COUNT(*) FROM curves"),
            "curves_with_measurement": _count("SELECT COUNT(*) FROM curves WHERE measurement IS NOT NULL"),
            "zone_datasets": _count("SELECT COUNT(*) FROM zone_datasets"),
        }

    if name == "resolve_columns":
        columns = arguments.get("columns") or []
        dataset_type = arguments.get("dataset_type", "")
        result = resolve_columns(conn, columns, dataset_type=dataset_type)
        return {"mapping": result}

    if name == "learn_alias":
        original_name = arguments.get("original_name", "")
        standard_mnemonic = arguments.get("standard_mnemonic", "")
        source = arguments.get("source", "agent")
        result = learn_alias(conn, original_name, standard_mnemonic, source)
        user = _current_user(conn)
        _audit(conn, user, "learn_alias", "alias", "", original_name,
               f"Agent learned alias: {original_name} -> {standard_mnemonic}")
        return result

    if name == "browse_pwls":
        parent_name = arguments.get("parent_id")  # callers pass parent name as parent_id
        if parent_name:
            rows = conn.execute(
                "SELECT property_id, property_name, parent_name FROM pwls_properties"
                " WHERE parent_name = ? ORDER BY property_name",
                [parent_name],
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT property_id, property_name, parent_name FROM pwls_properties"
                " WHERE parent_name IS NULL ORDER BY property_name"
            ).fetchall()
        return {"items": [{"id": r[0], "name": r[1], "parent_id": r[2]} for r in rows]}

    # ── Crossplot ─────────────────────────────────────────────────────────────

    if name == "get_crossplot_data":
        from services import crossplot_service
        well_ids = [w.strip() for w in arguments.get("well_ids", "").split(",") if w.strip()]
        with get_db.locked_connection() as _:
            result = crossplot_service.get_crossplot_data(
                conn, well_ids,
                arguments.get("x_curve", ""),
                arguments.get("y_curve", ""),
                arguments.get("color_curve"),
                [],
                [],
                arguments.get("depth_from"),
                arguments.get("depth_to"),
            )
        return result

    if name == "resolve_crossplot_curve":
        from services import crossplot_service
        with get_db.locked_connection() as _:
            result = crossplot_service.resolve_curve(
                conn,
                arguments.get("term", ""),
                arguments.get("well_ids") or [],
            )
        return result

    if name == "get_mineral_lines":
        from services import crossplot_service
        with get_db.locked_connection() as _:
            result = crossplot_service.get_mineral_lines(
                conn,
                arguments.get("x_curve", ""),
                arguments.get("y_curve", ""),
            )
        return result

    # ── Canvases ──────────────────────────────────────────────────────────────

    if name == "list_canvases":
        return {"canvases": get_canvases_for_project()}

    if name == "get_canvas":
        canvas_id = arguments.get("canvas_id", "")
        try:
            return get_canvas_by_id(canvas_id)
        except Exception as exc:
            return {"status": "error", "message": str(exc)}

    if name == "create_canvas":
        canvas_id = arguments.get("canvas_id", "")
        name_ = arguments.get("name", "")
        canvas_json = arguments.get("canvas_json") or {}
        result = create_canvas_record(canvas_id, name_, canvas_json)
        user = _current_user(conn)
        _audit(conn, user, "create", "canvas", canvas_id, name_,
               f"Agent created canvas '{name_}'")
        return result

    if name == "update_canvas":
        canvas_id = arguments.get("canvas_id", "")
        name_ = arguments.get("name", "")
        canvas_json = arguments.get("canvas_json") or {}
        result = update_canvas_record(canvas_id, name_, canvas_json)
        user = _current_user(conn)
        _audit(conn, user, "update", "canvas", canvas_id, name_,
               f"Agent updated canvas '{name_}'")
        return result

    if name == "delete_canvas":
        canvas_id = arguments.get("canvas_id", "")
        result = delete_canvas_record(canvas_id)
        user = _current_user(conn)
        _audit(conn, user, "delete", "canvas", canvas_id, "",
               f"Agent deleted canvas {canvas_id}")
        return {"status": "success", "canvas_id": result}

    # ── Renames & measurement ─────────────────────────────────────────────────

    if name == "rename_well":
        well_id = arguments.get("well_id", "")
        new_name = (arguments.get("new_name") or "").strip()
        err = _name_check(new_name)
        if err:
            return {"status": "error", "message": err}
        row = conn.execute("SELECT well_name FROM wells WHERE well_id = ?", [well_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Well not found"}
        old_name = row[0]
        conn.execute("UPDATE wells SET well_name = ? WHERE well_id = ?", [new_name, well_id])
        user = _current_user(conn)
        _audit(conn, user, "rename", "well", well_id, new_name,
               f"Renamed well '{old_name}' -> '{new_name}'", before=old_name, after=new_name)
        return {"status": "success", "well_id": well_id, "old_name": old_name, "new_name": new_name}

    if name == "rename_dataset":
        dataset_id = arguments.get("dataset_id", "")
        new_name = (arguments.get("new_name") or "").strip()
        err = _name_check(new_name)
        if err:
            return {"status": "error", "message": err}
        row = conn.execute("SELECT dataset_name FROM datasets WHERE dataset_id = ?", [dataset_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Dataset not found"}
        old_name = row[0]
        conn.execute("UPDATE datasets SET dataset_name = ? WHERE dataset_id = ?", [new_name, dataset_id])
        user = _current_user(conn)
        _audit(conn, user, "rename", "dataset", dataset_id, new_name,
               f"Renamed dataset '{old_name}' -> '{new_name}'", before=old_name, after=new_name)
        return {"status": "success", "dataset_id": dataset_id, "old_name": old_name, "new_name": new_name}

    if name == "rename_curve":
        curve_id = arguments.get("curve_id", "")
        new_name = (arguments.get("new_name") or "").strip()
        err = _name_check(new_name)
        if err:
            return {"status": "error", "message": err}
        row = conn.execute("SELECT curve_name FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Curve not found"}
        old_name = row[0]
        conn.execute("UPDATE curves SET curve_name = ?, curve_name_original = ? WHERE curve_id = ?",
                     [new_name, new_name, curve_id])
        user = _current_user(conn)
        _audit(conn, user, "rename", "curve", curve_id, new_name,
               f"Renamed curve '{old_name}' -> '{new_name}'", before=old_name, after=new_name)
        return {"status": "success", "curve_id": curve_id, "old_name": old_name, "new_name": new_name}

    if name == "rename_zone_dataset":
        dataset_id = arguments.get("dataset_id", "")
        new_name = (arguments.get("new_name") or "").strip()
        err = _name_check(new_name)
        if err:
            return {"status": "error", "message": err}
        row = conn.execute("SELECT name FROM zone_datasets WHERE id = ?", [dataset_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Zone dataset not found"}
        old_name = row[0]
        conn.execute("UPDATE zone_datasets SET name = ? WHERE id = ?", [new_name, dataset_id])
        user = _current_user(conn)
        _audit(conn, user, "rename", "zone_dataset", dataset_id, new_name,
               f"Renamed zone dataset '{old_name}' -> '{new_name}'", before=old_name, after=new_name)
        return {"status": "success", "dataset_id": dataset_id, "old_name": old_name, "new_name": new_name}

    if name == "update_curve_measurement":
        curve_id = arguments.get("curve_id", "")
        measurement = arguments.get("measurement")
        row = conn.execute("SELECT curve_name, measurement FROM curves WHERE curve_id = ?", [curve_id]).fetchone()
        if row is None:
            return {"status": "error", "message": "Curve not found"}
        old_measurement = row[1]
        conn.execute("SET enable_foreign_keys = false")
        try:
            if measurement is None:
                conn.execute(
                    "UPDATE curves SET measurement = NULL, measurement_source = NULL WHERE curve_id = ?",
                    [curve_id],
                )
            else:
                conn.execute(
                    "UPDATE curves SET measurement = ?, measurement_source = 'user' WHERE curve_id = ?",
                    [measurement, curve_id],
                )
        finally:
            conn.execute("SET enable_foreign_keys = true")
        user = _current_user(conn)
        _audit(conn, user, "update", "curve", curve_id, row[0],
               f"Agent updated measurement '{old_measurement}' -> '{measurement}'",
               before=old_measurement, after=measurement)
        return {"status": "success", "curve_id": curve_id, "old_measurement": old_measurement, "new_measurement": measurement}

    # ── UI actions ────────────────────────────────────────────────────────────
    # These return a ui_action payload; the API layer wraps it as an SSE event.

    if name in ("switch_view", "navigate_to_well", "open_import_wizard",
                "open_settings", "open_agent_panel"):
        return {"ui_action": True, "action": name, "params": arguments}

    raise KeyError(f"Unknown tool: {name}")
