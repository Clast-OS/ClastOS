from contextlib import contextmanager
import threading
from typing import Dict, Iterator, Optional

import duckdb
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

    def initialize(self, db_path: str) -> None:
        """Initialize the single connection to a DuckDB database file and setup schema."""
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
                self._connection = duckdb.connect(self._db_path)
                print("[DB] ✓ Connection established.")

                # Initialize schema every time we connect (it uses CREATE TABLE IF NOT EXISTS)
                print("[DB] Initializing schema...")
                init_schema(self._connection)
                print("[DB] ✓ Schema initialized.")
            except Exception as e:
                print(f"[DB] ✕ ERROR during initialization: {type(e).__name__}: {e}")
                self._connection = None
                raise e

            # Auto-detect active project if not in-memory
            if db_path != ':memory:':
                try:
                    import os
                    project = self._connection.execute("SELECT project_id, project_name FROM projects LIMIT 1").fetchone()
                    if project:
                        set_active_project(project[0], os.path.dirname(db_path), project[1])
                except Exception:
                    # Table might not exist yet during initial folder creation
                    pass

    def get_connection(self) -> duckdb.DuckDBPyConnection:
        """Get the active DuckDB connection."""
        with self._lock:
            if self._connection is None:
                self.initialize(self._db_path)
            return self._connection  # type: ignore

    def close(self) -> None:
        """Close the connection."""
        with self._lock:
            if self._connection is not None:
                try:
                    self._connection.close()
                except Exception:
                    pass
                self._connection = None

    @contextmanager
    def locked_connection(self) -> Iterator[duckdb.DuckDBPyConnection]:
        """Serialize all DB use for the shared DuckDB connection."""
        with self._lock:
            if self._connection is None:
                self.initialize(self._db_path)
            yield self._connection  # type: ignore

get_db = DuckDBConnectionManager()

# Global state for the currently active project
_active_project: Dict[str, Optional[str]] = {
    "project_id": None,
    "project_path": None,
    "project_name": None
}

def set_active_project(project_id: str, project_path: str, project_name: str):
    """Sets the globally active project metadata."""
    global _active_project
    _active_project["project_id"] = project_id
    _active_project["project_path"] = project_path
    _active_project["project_name"] = project_name

def get_active_project() -> dict:
    """Returns the globally active project metadata."""
    return _active_project
