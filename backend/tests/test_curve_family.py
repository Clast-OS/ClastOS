import duckdb
from concurrent.futures import ThreadPoolExecutor

from database.connection import get_db
from database.schema import init_schema
from services.curve_family import OTHER, resolve_family, valid_count
from services.coverage_backfill import backfill_missing_coverage
from tests.agent_tool_runtime import invoke_tool
from tests.workflow_fixtures import workflow_client  # noqa: F401


def _mem():
    conn = duckdb.connect(":memory:")
    init_schema(conn)
    return conn


def test_resolve_family_pwls_chains():
    conn = _mem()
    assert resolve_family(conn, "GR") == "GR"
    assert resolve_family(conn, "RHOB") == "DENSITY"
    assert resolve_family(conn, "NPHI") == "NEUTRON"
    assert resolve_family(conn, "DT") == "SONIC_DTC"
    assert resolve_family(conn, "DTS") == "SONIC_DTS"
    assert resolve_family(conn, "LLS") == "RES_MED"
    assert resolve_family(conn, "MSFL") == "RES_SHALLOW"
    assert resolve_family(conn, "CALI") == "CALIPER"
    assert resolve_family(conn, "PEF") == "PE"
    assert resolve_family(conn, "SP") == "SP"


def test_resolve_family_lld_override_and_unknown():
    conn = _mem()
    assert resolve_family(conn, "LLD") == "RES_DEEP"
    assert resolve_family(conn, "XYZNOPE") == OTHER
    assert resolve_family(conn, "") == OTHER
    assert resolve_family(conn, None) == OTHER


def test_valid_count_counts_only_good_samples():
    assert valid_count([0, 0, 3, 1, 3, 4]) == 2
    assert valid_count([]) == 0


def test_commit_stamps_family_and_counts(workflow_client, tmp_path):
    from tests.test_commit_log import LAS_TEXT

    src = tmp_path / "fam.las"
    src.write_text(LAS_TEXT)
    user_id = get_db.get_connection().execute("SELECT user_id FROM users LIMIT 1").fetchone()[0]
    from database.connection_project import get_active_project
    from vault.vault_store import store_file

    stored = store_file(get_active_project()["project_path"], str(src), user_id)
    invoke_tool("commit_log", {"vault_file_path": stored["file_path"], "file_name": "fam.las"})
    row = get_db.get_connection().execute(
        "SELECT family, valid_count, total_count FROM curves WHERE curve_name = 'GR'"
        " ORDER BY date_loaded DESC LIMIT 1"
    ).fetchone()
    assert row[0] == "GR"
    assert row[1] == 3 and row[2] == 3


def test_backfill_fills_null_rows(workflow_client):
    conn = get_db.get_connection()
    conn.execute("UPDATE curves SET family = NULL, valid_count = NULL WHERE curve_name = 'GAMMA'")
    result = backfill_missing_coverage(batch=100)
    assert result["filled"] >= 2
    assert result["remaining"] == 0
    rows = conn.execute("SELECT family, valid_count, total_count FROM curves WHERE curve_name = 'GAMMA'").fetchall()
    assert rows and all(row[1] == 5 and row[2] == 5 for row in rows)

def test_backfill_recomputes_suspect_samples_as_invalid(workflow_client):
    conn = get_db.get_connection()
    curve_id = conn.execute("SELECT curve_id FROM curves WHERE curve_name = 'GAMMA' LIMIT 1").fetchone()[0]
    conn.execute("UPDATE curve_data SET quality_flag = 1 WHERE curve_id = ? AND depth = 1000.0", [curve_id])
    conn.execute("UPDATE curves SET valid_count = total_count, total_count = 5 WHERE curve_id = ?", [curve_id])
    backfill_missing_coverage(batch=100)
    assert conn.execute("SELECT valid_count, total_count FROM curves WHERE curve_id = ?", [curve_id]).fetchone() == (4, 5)

def test_coverage_detail_reports_only_good_depth_intervals(workflow_client):
    conn = get_db.get_connection()
    well_id, curve_id = conn.execute("SELECT well_id, curve_id FROM curves WHERE curve_name = 'GAMMA' LIMIT 1").fetchone()
    conn.execute("UPDATE curve_data SET quality_flag = 1 WHERE curve_id = ? AND depth = 1000.0", [curve_id])
    backfill_missing_coverage(batch=100)
    detail = workflow_client.get(f"/project/coverage?well_id={well_id}").json()
    curve = next(item for item in detail["curves"] if item["curve_id"] == curve_id)
    assert curve["valid_intervals"] == [[1000.5, 1002.0]]
    assert curve["pct_valid"] == 80.0


def test_coverage_detail_splits_depth_gaps_without_sample_rate(workflow_client):
    """No loader stamps sample_rate: the gap step must come from the data, or
    a curve with a hole renders one spanning interval (false full coverage)."""
    import uuid

    from services.project_coverage import invalidate_coverage_intervals

    invalidate_coverage_intervals()
    conn = get_db.get_connection()
    well_id, dataset_id, loaded_by = conn.execute(
        "SELECT well_id, dataset_id, loaded_by FROM curves WHERE curve_name = 'GAMMA' LIMIT 1"
    ).fetchone()
    curve_id = str(uuid.uuid4())
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_name_original, "
        "curve_type, unit_original, unit, depth_from, depth_to, point_count, measurement, loaded_by) "
        "VALUES (?, ?, ?, 'RHOX', 'RHOX', 'raw', 'g/cc', 'g/cc', 1000, 1005, 4, 'bulk_density', ?)",
        [curve_id, dataset_id, well_id, loaded_by],
    )
    for depth in (1000.0, 1000.5, 1001.0, 1005.0):
        conn.execute(
            "INSERT INTO curve_data VALUES (?, ?, ?, ?, ?, ?, 0)",
            [curve_id, depth, depth, 2.3, 2.3, "g/cc"],
        )
    detail = workflow_client.get(f"/project/coverage?well_id={well_id}").json()
    curve = next(item for item in detail["curves"] if item["curve_id"] == curve_id)
    assert curve["valid_intervals"] == [[1000.0, 1001.0], [1005.0, 1005.0]]


def test_coverage_endpoint_matrix_and_detail(workflow_client):
    client = workflow_client
    matrix = client.get("/project/coverage").json()
    assert "wells" in matrix and len(matrix["wells"]) >= 2
    assert "curves" not in matrix
    well_id = matrix["wells"][0]["well_id"]
    detail = client.get(f"/project/coverage?well_id={well_id}").json()
    assert detail["wells"][0]["well_id"] == well_id
    assert "curves" in detail and len(detail["curves"]) >= 1
    assert "family" in detail["wells"][0]["families"][0]
    assert "datasets" in detail["wells"][0]
    curve = detail["curves"][0]
    assert "dataset_name" in curve and "source_file" in curve and "file_type" in curve

def test_coverage_and_zone_reads_serialize_shared_duckdb_access(workflow_client):
    from api.inventory_routes.db import run_locked_db
    from api.zones_datasets import list_all
    from services.project_coverage import get_project_coverage

    well_id = get_db.get_connection().execute("SELECT well_id FROM wells LIMIT 1").fetchone()[0]
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [
            pool.submit(run_locked_db, get_project_coverage, well_id),
            pool.submit(list_all, well_id),
            pool.submit(run_locked_db, get_project_coverage, well_id),
            pool.submit(list_all, well_id),
            pool.submit(run_locked_db, get_project_coverage, well_id),
            pool.submit(list_all, well_id),
        ]
        results = [future.result(timeout=10) for future in futures]
    assert all("wells" in result for result in results if isinstance(result, dict) and "wells" in result)
    assert all(isinstance(result, list) for result in results if isinstance(result, list))


def test_coverage_agent_tool(workflow_client):
    from tests.agent_tool_runtime import invoke_tool

    result = invoke_tool("get_coverage_matrix", {})
    assert len(result["wells"]) >= 2
    well_id = result["wells"][0]["well_id"]
    scoped = invoke_tool("get_coverage_matrix", {"well_id": well_id})
    assert scoped["wells"][0]["well_id"] == well_id
    assert "curves" in scoped
