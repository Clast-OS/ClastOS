"""Data model migration: lifecycle_stage + created_at columns."""
import duckdb
import logging

logger = logging.getLogger(__name__)


def run_migration(conn: duckdb.DuckDBPyConnection) -> None:
    columns: list[tuple[str, str, str]] = [
        ("curves", "lifecycle_stage", "TEXT DEFAULT 'production'"),
        ("curves", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
        ("datasets", "lifecycle_stage", "TEXT DEFAULT 'production'"),
        ("datasets", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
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
    _drop_legacy_curve_data_not_null(conn)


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