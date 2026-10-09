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
    try:
        from services.curve_dedupe import dedupe_duplicate_curves
        dedupe_duplicate_curves(conn)
    except Exception as e:
        logger.warning("Migration could not consolidate duplicate curves: %s", e)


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