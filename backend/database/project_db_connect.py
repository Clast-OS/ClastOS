"""Open project DuckDB files with stable recovery errors."""
import os

import duckdb


def open_project_database(db_path: str) -> duckdb.DuckDBPyConnection:
    try:
        return duckdb.connect(db_path)
    except Exception as exc:
        wal_path = f"{db_path}.wal"
        if os.path.exists(wal_path):
            raise RuntimeError(
                "Project database could not be opened because WAL recovery "
                "failed. Restore or remove the WAL before reopening."
            ) from exc
        raise RuntimeError(
            "Project database could not be opened. The DuckDB file may be "
            "corrupted or locked by another process."
        ) from exc
