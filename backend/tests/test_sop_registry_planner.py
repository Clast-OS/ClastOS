import json
import uuid

from database.connection import get_db
from services.sops import execute_sop_plan, preview_sop_plan, resolve_sop
from tests.test_sop_registry_planner_helpers import _contract, _logic
from tests.workflow_fixtures import workflow_client  # noqa: F401


def test_sop_preview_resolves_user_nodes_zones_and_visuals(workflow_client, tmp_path):
    _write_node(tmp_path)
    with get_db.locked_connection() as conn:
        _seed_sp_and_zones(conn)
        _write_sop(tmp_path)
        preview = preview_sop_plan(conn, "/vshale craigs")

    assert resolve_sop("/VShale_for_CRAIGS")["id"] == "VShale_for_CRAIGS"
    assert preview["status"] == "ready"
    assert preview["steps"][0]["node_id"] == "sp_vsh"
    assert preview["steps"][0]["params"] == {"sp_clean_source": "min_value", "sp_shale_source": "max_value"}
    assert preview["visual_outputs"][0]["type"] == "crossplot"


def test_sop_execute_runs_user_node_and_returns_artifacts(workflow_client, tmp_path):
    _write_node(tmp_path)
    with get_db.locked_connection() as conn:
        _seed_sp_and_zones(conn)
        _write_sop(tmp_path)
        result = execute_sop_plan(conn, "/VShale_for_CRAIGS")

    assert result["status"] == "done"
    assert result["persisted_outputs"][0]["curve_name"] == "VSH_SP"
    assert result["visual_outputs"][1]["type"] == "histogram"


def test_sop_execute_allows_builtin_vshale_fallback(workflow_client, tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("builtin.sop.json").write_text(json.dumps({
        "id": "builtin", "aliases": ["/builtin"], "allowed_nodes": ["built_in:vshale"],
        "parameter_policy": {"endpoint_policy": "min_max_per_zone"},
    }))
    with get_db.locked_connection() as conn:
        result = execute_sop_plan(conn, "/builtin")

    assert result["status"] == "done"
    assert result["persisted_outputs"][0]["curve_name"] == "VSH_GR"


def _write_node(tmp_path):
    root = tmp_path / "workflow_project" / "UserNodes" / "sp_vsh"
    root.mkdir(parents=True)
    root.joinpath("logic.py").write_text(_logic())
    root.joinpath("sp_vsh.node.json").write_text(json.dumps(_contract()))


def _write_sop(tmp_path):
    root = tmp_path / "workflow_project" / "UserSOPs"
    root.mkdir()
    root.joinpath("VShale_for_CRAIGS.sop.json").write_text(json.dumps({
        "id": "VShale_for_CRAIGS", "aliases": ["/vshale craigs"], "intent": "calculate_volume_of_shale",
        "allowed_nodes": ["user_node:sp_vsh"],
        "scope_policy": {"zone_dataset": "ZONES_CRAIG"},
        "parameter_policy": {"endpoint_policy": "min_max_per_zone"},
        "visual_outputs": [{"type": "crossplot", "x": "RHOB", "y": "NPHI"}, {"type": "histogram", "curve": "volume_of_shale", "group_by": "zone"}],
    }))


def _seed_sp_and_zones(conn):
    row = conn.execute("SELECT well_id, dataset_id, loaded_by FROM curves WHERE curve_name='GAMMA' LIMIT 1").fetchone()
    curve_id, zone_ds, zone_id = str(uuid.uuid4()), str(uuid.uuid4()), str(uuid.uuid4())
    conn.execute("INSERT INTO curves (curve_id,dataset_id,well_id,curve_name,curve_name_original,curve_type,unit_original,unit,depth_from,depth_to,point_count,loaded_by,measurement) VALUES (?,?,?,?,?,'raw','mV','mV',1000,1002,5,?,?)", [curve_id, row[1], row[0], "SP", "SP", row[2], "spontaneous_potential"])
    for idx, value in enumerate([-50, -25, 0, -10, -5]):
        depth = 1000.0 + 0.5 * idx
        conn.execute("INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, 'mV', 0)", [curve_id, depth, depth, value, value])
    conn.execute("INSERT INTO zone_datasets VALUES (?, ?, 'ZONES_CRAIG', 'zonation', 1000, 1002, NULL, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", [zone_ds, row[0]])
    conn.execute("INSERT INTO zone_slots VALUES (?, ?, NULL, 1, 1000, 1002, 'A', NULL, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)", [zone_id, zone_ds])
