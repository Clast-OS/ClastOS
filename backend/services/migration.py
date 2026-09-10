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