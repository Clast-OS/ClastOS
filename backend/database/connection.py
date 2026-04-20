from contextlib import contextmanager
import threading
from typing import Iterator, Optional

import duckdb
from database.connection_project import set_active_project
from database.project_db_connect import open_project_database
from database.schema import init_schema


class DuckDBConnectionManager:
    _instance: Optional['DuckDBConnectionManager'] = None
    _connection: Optional[duckdb.DuckDBPyConnection] = None
    _db_path: str = ':memory:'
    _lock: threading.RLock

    def __new__(cls) -> 'DuckDBConnectionManager':
        if cls._instance is None:
            cls._instance = super(DuckDBConnectionManager, cls).__new__(cls)
            cls._instance._lock = threading.RLock()
        return cls._instance

    def initialize(self, db_path: str, force: bool = False) -> None:
        with self._lock:
            print(f"[DB] Initializing connection to: {db_path}")
            self._db_path = db_path
            if self._connection is not None:
                try:
                    print("[DB] Closing existing connection...")
                    self._connection.close()
                except Exception as e:
                    print(f"[DB] Warning: Failed to close old connection: {e}")

            try:
                print("[DB] Calling duckdb.connect()...")
                self._connection = open_project_database(self._db_path, force=force)
                print("[DB] ✓ Connection established.")
                print("[DB] Initializing schema...")
                init_schema(self._connection)
                print("[DB] ✓ Schema initialized.")
            except Exception as e:
                print(f"[DB] ✕ ERROR during initialization: {type(e).__name__}: {e}")
                self._connection = None
                raise e

            if db_path != ':memory:':
                try:
                    import os
                    project = self._connection.execute(
                        "SELECT project_id, project_name FROM projects LIMIT 1"
                    ).fetchone()
                    if project:
                        set_active_project(project[0], os.path.dirname(db_path), project[1])
                except Exception:
                    pass

    def get_connection(self) -> duckdb.DuckDBPyConnection:
        with self._lock:
            if self._connection is None:
                self.initialize(self._db_path)
            return self._connection  # type: ignore

    def close(self) -> None:
        with self._lock:
            if self._connection is not None:
                try:
                    self._connection.close()
                except Exception:
                    pass
                self._connection = None

    @contextmanager
    def locked_connection(self) -> Iterator[duckdb.DuckDBPyConnection]:
        with self._lock:
            if self._connection is None:
                self.initialize(self._db_path)
            yield self._connection  # type: ignore


get_db = DuckDBConnectionManager()
