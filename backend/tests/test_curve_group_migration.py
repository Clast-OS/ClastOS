"""Legacy project DBs predate curves.curve_group; opening the project must add
the column without touching existing rows, so SONIC_LAB outputs can be saved
into datasets that were loaded before the group concept existed."""

import duckdb

from database.schema import init_schema


def _legacy_database() -> duckdb.DuckDBPyConnection:
    """A project database whose ``curves`` table predates the group concept.

    Hand-built (like a real legacy file) instead of dropping the column from
    the current schema: DuckDB refuses to drop a column an index depends on,
    and the healing path that matters is ``ALTER TABLE ... ADD COLUMN``.
    """
    conn = duckdb.connect(":memory:")
    conn.execute(
        """
        CREATE TABLE curves (
            curve_id TEXT PRIMARY KEY,
            dataset_id TEXT NOT NULL,
            well_id TEXT NOT NULL,
            curve_name TEXT NOT NULL,
            curve_type TEXT NOT NULL,
            unit TEXT NOT NULL,
            depth_from DOUBLE NOT NULL,
            depth_to DOUBLE NOT NULL,
            point_count INTEGER NOT NULL,
            version_number INTEGER NOT NULL DEFAULT 1,
            date_loaded TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            loaded_by TEXT NOT NULL,
            is_active BOOLEAN NOT NULL DEFAULT TRUE
        )
        """
    )
    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name,"
        " curve_type, unit, depth_from, depth_to, point_count, loaded_by)"
        " VALUES ('curve-1', 'd1', 'w1', 'GR', 'raw', 'API', 1.0, 3.0, 3, 'SYSTEM')"
    )
    return conn


def test_opening_a_legacy_project_adds_curve_group_without_touching_rows():
    conn = _legacy_database()

    # What happens whenever get_db opens a project database: the schema
    # helpers heal every missing column, including the new group.
    init_schema(conn)

    columns = [row[1] for row in conn.execute("PRAGMA table_info('curves')").fetchall()]
    assert "curve_group" in columns
    row = conn.execute(
        "SELECT curve_name, curve_group FROM curves WHERE curve_id = 'curve-1'"
    ).fetchone()
    assert row == ("GR", None)


def test_grouped_curves_persist_after_the_upgrade():
    conn = _legacy_database()
    init_schema(conn)

    conn.execute(
        "INSERT INTO curves (curve_id, dataset_id, well_id, curve_name,"
        " curve_type, unit, depth_from, depth_to, point_count, curve_group, loaded_by)"
        " VALUES ('curve-2', 'd1', 'w1', 'STC_P_R', 'workflow', 'us/ft', 1.0,"
        " 3.0, 3, 'SONIC_LAB', 'SYSTEM')"
    )
    rows = conn.execute(
        "SELECT curve_name, curve_group FROM curves WHERE dataset_id = 'd1'"
        " ORDER BY curve_name"
    ).fetchall()
    assert rows == [("GR", None), ("STC_P_R", "SONIC_LAB")]
