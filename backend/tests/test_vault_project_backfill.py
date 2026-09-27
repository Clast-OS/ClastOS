"""Vault project backfill over real DuckDB: legacy NULL rows get attributed."""
import duckdb
import pytest

from database.schema import init_schema
from services.migration import run_migration


def _seed_user_project(conn: duckdb.DuckDBPyConnection, pid: str) -> None:
    conn.execute(
        "INSERT INTO users (user_id, username, machine_name, role)"
        " VALUES ('tester', 'test', 'test-mach', 'admin')"
    )
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        f" VALUES ('{pid}', 'P', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )


def _vault_row(conn: duckdb.DuckDBPyConnection, fid: str, well: str | None) -> None:
    conn.execute(
        "INSERT INTO vault_files (file_id, project_id, well_id, file_name, file_path,"
        " file_type, file_size_bytes, checksum_sha256, loaded_by)"
        " VALUES (?, NULL, ?, ?, 'vault/x.las', 'las', 10, 'h', 'tester')",
        [fid, well, f"{fid}.las"],
    )


def test_backfill_attributes_linked_and_sole_project_unlinked() -> None:
    conn = duckdb.connect()
    init_schema(conn, lightweight=True)
    _seed_user_project(conn, "p1")
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE)"
    )
    _vault_row(conn, "f-linked", "w1")
    _vault_row(conn, "f-loose", None)
    run_migration(conn)
    run_migration(conn)  # idempotent
    assert conn.execute(
        "SELECT project_id FROM vault_files WHERE file_id = 'f-linked'"
    ).fetchone()[0] == "p1"
    assert conn.execute(
        "SELECT project_id FROM vault_files WHERE file_id = 'f-loose'"
    ).fetchone()[0] == "p1"
    conn.close()


def test_backfill_leaves_ambiguous_unlinked_rows_alone() -> None:
    conn = duckdb.connect()
    init_schema(conn, lightweight=True)
    _seed_user_project(conn, "p1")
    conn.execute(
        "INSERT INTO projects (project_id, project_name, coordinate_system,"
        " depth_reference, unit_system, created_by, software_version)"
        " VALUES ('p2', 'Q', 'EPSG:4326', 'KB', 'm', 'tester', '0.1.0')"
    )
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE)"
    )
    _vault_row(conn, "f-linked", "w1")
    _vault_row(conn, "f-loose", None)
    run_migration(conn)
    assert conn.execute(
        "SELECT project_id FROM vault_files WHERE file_id = 'f-linked'"
    ).fetchone()[0] == "p1"
    assert conn.execute(
        "SELECT project_id FROM vault_files WHERE file_id = 'f-loose'"
    ).fetchone()[0] is None
    conn.close()


def test_store_file_records_project_id(tmp_path) -> None:
    from database.connection import get_db
    from vault.vault_store import store_file

    get_db.initialize(":memory:", force=True)
    conn = get_db.get_connection()
    init_schema(conn, lightweight=True)
    _seed_user_project(conn, "p1")
    conn.execute(
        "INSERT INTO wells (well_id, well_name, project_id, loaded_by, is_active)"
        " VALUES ('w1', 'Well-A', 'p1', 'tester', TRUE)"
    )
    source = tmp_path / "run.las"
    source.write_text("~Version\n")
    stored = store_file(str(tmp_path), str(source), user_id="tester", well_id="w1")
    assert stored["project_id"] == "p1"
    loose = store_file(str(tmp_path), str(source), user_id="tester")
    assert loose["project_id"] == "p1"
    get_db.close()


@pytest.fixture(autouse=True)
def _restore_memory_db():
    yield
    from database.connection import get_db

    try:
        get_db.close()
    except Exception:
        pass
