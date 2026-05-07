import json
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import duckdb
import pytest

from database.schema import init_schema


def _seeded_db(db_path: str) -> dict[str, Any]:
    conn = duckdb.connect(db_path)
    init_schema(conn)
    user_id = str(uuid.uuid4())
    project_id = str(uuid.uuid4())
    well_id = str(uuid.uuid4())
    dataset_id = str(uuid.uuid4())

    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role) VALUES (?, 'tester', 'm', 'admin')",
        [user_id],
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system, depth_reference, unit_system, created_by, software_version) VALUES (?, 'Test', 'EPSG:4326', 'KB', 'm', ?, '0.1.0')",
        [project_id, user_id],
    )
    conn.execute("INSERT INTO wells (well_id, project_id, well_name, loaded_by) VALUES (?, ?, 'W1', ?)", [well_id, project_id, user_id])
    conn.execute("INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by) VALUES (?, ?, 'DS1', 'raw', 100, 200, 'MD', ?)", [dataset_id, well_id, user_id])

    from services.migration import run_migration
    run_migration(conn)

    return {"conn": conn, "user_id": user_id, "well_id": well_id, "dataset_id": dataset_id}


def _add_curve(conn: duckdb.DuckDBPyConnection, name: str, dataset_id: str, well_id: str,
               user_id: str, lifecycle: str, created_offset_hours: int = 0) -> str:
    curve_id = str(uuid.uuid4())
    created = datetime.now() - timedelta(hours=created_offset_hours)
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name, curve_type, unit, depth_from, depth_to, point_count, min_value, max_value, mean_value, loaded_by, lifecycle_stage, created_at) VALUES (?, ?, ?, ?, 'raw', 'UNIT', 100, 200, 5, 1, 5, 3, ?, ?, ?)",
        [curve_id, dataset_id, well_id, name, user_id, lifecycle, created],
    )
    conn.execute(
        "INSERT INTO curve_data (curve_id, depth, depth_original, value, value_original, unit_original, quality_flag) VALUES (?, 100, 100, 1.0, 1.0, 'UNIT', 0)",
        [curve_id],
    )
    return curve_id


@pytest.mark.asyncio
async def test_janitor_removes_trash_curves(tmp_path: Path):
    from services.janitor import cleanup_expired
    db_path = str(tmp_path / "test.duckdb")
    db = _seeded_db(db_path)
    conn, user_id, well_id, ds_id = db["conn"], db["user_id"], db["well_id"], db["dataset_id"]

    cid = _add_curve(conn, "TRASH_CURVE", ds_id, well_id, user_id, "trash", 0)

    curve_count_before = conn.execute("SELECT COUNT(*) FROM curves").fetchone()[0]
    data_count_before = conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0]

    deleted = await cleanup_expired(conn)

    assert deleted["curves"] >= 1
    assert deleted["curve_data"] >= 1

    exists = conn.execute(
        "SELECT COUNT(*) FROM curves WHERE curve_id = ?", [cid]
    ).fetchone()[0]
    assert exists == 0

    assert conn.execute("SELECT COUNT(*) FROM curve_data").fetchone()[0] < data_count_before
    conn.close()


@pytest.mark.asyncio
async def test_janitor_removes_expired_test_curves(tmp_path: Path):
    from services.janitor import cleanup_expired

    db_path = str(tmp_path / "test.duckdb")
    db = _seeded_db(db_path)
    conn, user_id, well_id, ds_id = db["conn"], db["user_id"], db["well_id"], db["dataset_id"]

    cid = _add_curve(conn, "OLD_TEST", ds_id, well_id, user_id, "test", 48)

    deleted = await cleanup_expired(conn)
    assert deleted["curves"] >= 1

    exists = conn.execute("SELECT COUNT(*) FROM curves WHERE curve_id = ?", [cid]).fetchone()[0]
    assert exists == 0
    conn.close()


@pytest.mark.asyncio
async def test_janitor_preserves_production_curves(tmp_path: Path):
    from services.janitor import cleanup_expired

    db_path = str(tmp_path / "test.duckdb")
    db = _seeded_db(db_path)
    conn, user_id, well_id, ds_id = db["conn"], db["user_id"], db["well_id"], db["dataset_id"]

    cid = _add_curve(conn, "PROD", ds_id, well_id, user_id, "production", 48)
    deleted = await cleanup_expired(conn)
    assert deleted.get("curves", 0) == 0

    exists = conn.execute("SELECT COUNT(*) FROM curves WHERE curve_id = ?", [cid]).fetchone()[0]
    assert exists == 1
    conn.close()


@pytest.mark.asyncio
async def test_janitor_logs_to_audit_log(tmp_path: Path):
    from services.janitor import cleanup_expired

    db_path = str(tmp_path / "test.duckdb")
    db = _seeded_db(db_path)
    conn, user_id, well_id, ds_id = db["conn"], db["user_id"], db["well_id"], db["dataset_id"]

    _add_curve(conn, "TRASH_ME", ds_id, well_id, user_id, "trash", 0)

    audit_before = conn.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0]
    await cleanup_expired(conn)
    audit_after = conn.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0]

    assert audit_after > audit_before
    row = conn.execute(
        "SELECT action_type, object_type FROM audit_log ORDER BY timestamp DESC LIMIT 1"
    ).fetchone()
    assert row[0] == "JANITOR_CLEANUP"
    assert row[1] == "janitor_cleanup"
    conn.close()


@pytest.mark.asyncio
async def test_janitor_removes_orphan_datasets(tmp_path: Path):
    from services.janitor import cleanup_expired

    db_path = str(tmp_path / "test.duckdb")
    db = _seeded_db(db_path)
    conn, user_id, well_id, ds_id = db["conn"], db["user_id"], db["well_id"], db["dataset_id"]

    trash_ds = str(uuid.uuid4())
    created = datetime.now()
    conn.execute(
        "INSERT INTO datasets (dataset_id, well_id, dataset_name, dataset_type, depth_from, depth_to, depth_type, loaded_by, lifecycle_stage, created_at) VALUES (?, ?, 'TRASH_DS', 'raw', 100, 200, 'MD', ?, 'trash', ?)",
        [trash_ds, well_id, user_id, created],
    )
    cid = _add_curve(conn, "TRASH_CV", trash_ds, well_id, user_id, "trash", 0)

    conn.execute(
        "UPDATE curves SET lifecycle_stage = 'trash', created_at = ? WHERE curve_id = ?",
        [created, cid],
    )

    deleted = await cleanup_expired(conn)
    assert deleted.get("datasets", 0) >= 1

    exists = conn.execute("SELECT COUNT(*) FROM datasets WHERE dataset_id = ?", [trash_ds]).fetchone()[0]
    assert exists == 0
    conn.close()