"""Data model migration: lifecycle columns, vault project scoping."""
import duckdb
import logging

logger = logging.getLogger(__name__)


def run_migration(conn: duckdb.DuckDBPyConnection) -> None:
    columns: list[tuple[str, str, str]] = [
        ("curves", "lifecycle_stage", "TEXT DEFAULT 'production'"),
        ("curves", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
        ("datasets", "lifecycle_stage", "TEXT DEFAULT 'production'"),
        ("datasets", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
        ("vault_files", "project_id", "TEXT"),
    ]
    for table, column, col_def in columns:
        try:
            conn.execute(
                f"ALTER TABLE {table} "
                f"ADD COLUMN IF NOT EXISTS {column} {col_def}"
            )
        except Exception as e:
            logger.warning("Migration failed to add %s.%s: %s", table, column, e)
            raise
    _backfill_vault_project_ids(conn)
    _drop_legacy_curve_data_not_null(conn)
    _backfill_neutron_reversed_scale(conn)
    _heal_purge_data_shuttle(conn)


def _backfill_vault_project_ids(conn: duckdb.DuckDBPyConnection) -> None:
    """Attribute pre-scoping vault rows to their project.

    Linked files take their well's project. Unlinked files take the sole
    project in the database (the normal one-project-per-file layout) and are
    left alone when several projects share a database, where ownership is
    genuinely ambiguous.
    """
    try:
        conn.execute(
            """
            UPDATE vault_files SET project_id = (
                SELECT w.project_id FROM wells w WHERE w.well_id = vault_files.well_id
            )
            WHERE project_id IS NULL AND well_id IS NOT NULL
            """
        )
        projects = conn.execute("SELECT project_id FROM projects").fetchall()
        if len(projects) == 1:
            conn.execute(
                "UPDATE vault_files SET project_id = ?"
                " WHERE project_id IS NULL AND well_id IS NULL",
                [projects[0][0]],
            )
    except Exception as e:
        logger.warning("Migration could not backfill vault project ids: %s", e)


def _heal_purge_data_shuttle(conn: duckdb.DuckDBPyConnection) -> None:
    """Finish trash-purge data shuttles a crash interrupted.

    Empty Trash temporarily re-points a data-carrying curve's rows through
    a twin row because DuckDB cannot update such a curve in place. A crash
    mid-purge can leave the data on the twin; heal it back on project open
    so no curve is ever left without its data.
    """
    try:
        from database.project_entities.trash_purge import heal_purge_twins
        heal_purge_twins(conn)
    except Exception as e:
        logger.warning("Migration could not heal purge data shuttles: %s", e)


def _drop_legacy_curve_data_not_null(conn: duckdb.DuckDBPyConnection) -> None:
    """Align pre-null-pipeline project DBs with the current curve_data definition.

    Legacy files carry NOT NULL on value/value_original, but the loader
    stores NaN nulls as NULL (flagged via quality_flag). Without this drop,
    every commit containing nulls fails with a constraint error. New DBs
    already create these columns nullable, so the PRAGMA guard makes this a
    no-op for them.
    """
    try:
        notnull = {
            row[1] for row in conn.execute("PRAGMA table_info(curve_data)").fetchall()
            if row[3]
        }
    except Exception as e:
        logger.warning("Migration could not inspect curve_data: %s", e)
        return
    for column in ("value", "value_original"):
        if column not in notnull:
            continue
        try:
            conn.execute(f'ALTER TABLE curve_data ALTER "{column}" DROP NOT NULL')
        except Exception as e:
            logger.warning("Migration failed to drop NOT NULL on curve_data.%s: %s", column, e)


def _backfill_neutron_reversed_scale(conn: duckdb.DuckDBPyConnection) -> None:
    """Heal pre-D-196 neutron display defaults to the reversed convention.

    The seed used to store the forward scale (-0.15 to 0.45, not reversed);
    D-120 locks NPHI at 0.45 to -0.15 reversed. Only rows still carrying the
    exact forward seed values are rewritten, so operator-customized scales
    are never clobbered. Idempotent: re-running on a healed database is a
    no-op. New databases already seed the reversed row.
    """
    try:
        conn.execute(
            """
            UPDATE curve_display_defaults
            SET scale_min = 0.45, scale_max = -0.15, scale_reversed = TRUE
            WHERE quantity_type = 'neutron_porosity'
            AND scale_min = -0.15 AND scale_max = 0.45
            AND scale_reversed = FALSE
            """
        )
    except Exception as e:
        logger.warning("Migration could not backfill neutron reversed scale: %s", e)