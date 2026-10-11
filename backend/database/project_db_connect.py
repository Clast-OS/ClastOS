"""Open project DuckDB files with stable recovery errors."""
import gc
import os
import re
import signal
import time

import duckdb

_LOCK_PID_RE = re.compile(r'\(PID\s+(\d+)\)')


def _kill_lock_holder(error_msg: str) -> None:
    """Send SIGKILL to the process DuckDB says is holding the file lock."""
    m = _LOCK_PID_RE.search(error_msg)
    if not m:
        return
    pid = int(m.group(1))
    if pid == os.getpid():
        return
    try:
        os.kill(pid, signal.SIGKILL)
        time.sleep(0.3)  # let the OS reclaim the lock
    except (ProcessLookupError, PermissionError):
        pass


def _force_release_duckdb_lock(db_path: str, error_msg: str = "") -> None:
    for suffix in (".wal", ".lock"):
        p = f"{db_path}{suffix}"
        if os.path.exists(p):
            try:
                os.remove(p)
            except OSError:
                pass
    _kill_lock_holder(error_msg)
    gc.collect()


def _bounded(conn: duckdb.DuckDBPyConnection) -> duckdb.DuckDBPyConnection:
    # Laptop-first: DuckDB defaults to 80% of system RAM (12GB+ here),
    # which can OOM a shared machine on one pathological query. Queries in
    # this app are KBs-to-MBs; beyond budget DuckDB spills to temp disk
    # instead of dying, so 2GB is generous headroom, not a limit on data.
    conn.execute("SET memory_limit='2GB'")
    # Laptop coexistence: DuckDB defaults to every core (10 here), which
    # contends with Electron, dev servers, and browsers on big parallel
    # queries. Our queries are ms-scale; 6 threads keeps them fast while
    # leaving headroom for the rest of the machine.
    conn.execute("SET threads TO 6")
    return conn


def open_project_database(db_path: str, force: bool = False) -> duckdb.DuckDBPyConnection:
    try:
        return _bounded(duckdb.connect(db_path))
    except Exception as exc:
        raw = str(exc)
        wal_path = f"{db_path}.wal"
        has_wal = os.path.exists(wal_path)

        if force:
            _force_release_duckdb_lock(db_path, raw)
            try:
                return _bounded(duckdb.connect(db_path))
            except Exception as exc2:
                raise RuntimeError(
                    f"Project database could not be opened even after recovery "
                    f"({exc2}). The database file may be corrupted."
                ) from exc2

        if has_wal:
            raise RuntimeError(
                "Project database could not be opened because WAL recovery "
                "failed. Restore or remove the WAL before reopening."
            ) from exc

        raise RuntimeError(
            f"Project database could not be opened. The DuckDB file may be "
            f"corrupted or locked by another process. ({raw})"
        ) from exc
