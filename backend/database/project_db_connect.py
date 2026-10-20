"""Open project DuckDB files with stable, actionable recovery errors.

DuckDB is single-writer: only one process can hold a project file open for
writing. A second process gets an IOException instead of a clean error, and
the ``.wal`` file it then sees on disk belongs to the *first* process, not to
a half-finished recovery. Reading that as "WAL recovery failed" is what
produces the destructive "remove the WAL" advice, so the two failure modes
are classified from the DuckDB message itself and never inferred from the
mere presence of a WAL file.
"""
from __future__ import annotations

import gc
import logging
import os
import re
import signal
import subprocess
import time
from typing import Optional, Tuple

import duckdb

logger = logging.getLogger(__name__)

_LOCK_PID_RE = re.compile(r'\(PID\s+(\d+)\)')
_LOCK_MARKERS = ("Could not set lock on file", "Conflicting lock is held")
_WAL_MARKERS = ("Failure while replaying WAL", "replaying WAL file")

_TERMINATE_GRACE_SECONDS = 3.0
_LOCK_RELEASE_TIMEOUT_SECONDS = 15.0
_RETRY_INTERVAL_SECONDS = 0.25


class ProjectDatabaseError(RuntimeError):
    """Base class for project database failures that are safe to show users."""


class ProjectLockedError(ProjectDatabaseError):
    """Another process holds the DuckDB write lock on the project file."""

    def __init__(self, message: str, holder_pid: Optional[int] = None) -> None:
        super().__init__(message)
        self.holder_pid = holder_pid


class ProjectWalRecoveryError(ProjectDatabaseError):
    """DuckDB could not replay the project's write-ahead log."""


def _is_lock_conflict(message: str) -> bool:
    return any(marker in message for marker in _LOCK_MARKERS)


def _is_wal_replay_failure(message: str) -> bool:
    return any(marker in message for marker in _WAL_MARKERS)


def _lock_holder_pid(message: str) -> Optional[int]:
    match = _LOCK_PID_RE.search(message)
    return int(match.group(1)) if match else None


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


def _connect(db_path: str) -> duckdb.DuckDBPyConnection:
    return _bounded(duckdb.connect(db_path))


def _process_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def _wait_for_exit(pid: int, timeout: float) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if not _process_alive(pid):
            return True
        time.sleep(0.1)
    return not _process_alive(pid)


def _process_holds_file(pid: int, db_path: str) -> bool:
    """Confirm the reported PID still has the project file open.

    DuckDB names the process holding the lock, but by the time we act on it
    that process may have exited and its PID may belong to something else
    entirely. Killing an unrelated process is not an acceptable recovery
    step, so the file handle is checked first.
    """
    try:
        result = subprocess.run(
            ["lsof", "-p", str(pid)],
            capture_output=True,
            text=True,
            timeout=10,
        )
    except (OSError, subprocess.SubprocessError):
        # lsof is unavailable here; fall back to trusting DuckDB's report.
        return True
    if result.returncode != 0 and not result.stdout:
        return False
    return db_path in result.stdout


def _terminate_holder(pid: int, db_path: str) -> None:
    """Stop the process holding the DuckDB lock, preferring a clean exit."""
    if not _process_holds_file(pid, db_path):
        logger.warning(
            "Lock holder %s no longer has %s open; not terminating it",
            pid, db_path,
        )
        return
    try:
        os.kill(pid, signal.SIGTERM)
    except (ProcessLookupError, PermissionError):
        return
    if _wait_for_exit(pid, _TERMINATE_GRACE_SECONDS):
        return
    # The holder can be wedged inside a blocking DuckDB call, where the
    # interpreter never runs its signal handler. DuckDB's WAL is crash-safe:
    # the next open replays it, so a hard kill loses no committed data.
    try:
        os.kill(pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        return
    _wait_for_exit(pid, _TERMINATE_GRACE_SECONDS)


def _connect_when_unlocked(
    db_path: str, timeout: float
) -> Tuple[Optional[duckdb.DuckDBPyConnection], Optional[Exception]]:
    """Retry the real connect until the file lock frees up."""
    deadline = time.monotonic() + timeout
    last_exc: Optional[Exception] = None
    while True:
        try:
            return _connect(db_path), None
        except Exception as exc:  # noqa: BLE001 - re-raised by the caller
            last_exc = exc
            if not _is_lock_conflict(str(exc)) or time.monotonic() >= deadline:
                return None, last_exc
            time.sleep(_RETRY_INTERVAL_SECONDS)


def _quarantine_wal(db_path: str) -> Optional[str]:
    """Move an unreplayable WAL aside instead of deleting it.

    The transactions it holds are still the user's data, so the file is kept
    for a manual restore rather than destroyed.
    """
    wal_path = f"{db_path}.wal"
    if not os.path.exists(wal_path):
        return None
    quarantine = f"{wal_path}.corrupt-{int(time.time())}"
    try:
        os.replace(wal_path, quarantine)
    except OSError:
        return None
    return quarantine


def _open_after_lock_release(
    db_path: str, exc: Exception, force: bool
) -> duckdb.DuckDBPyConnection:
    raw = str(exc)
    holder_pid = _lock_holder_pid(raw)
    if not force:
        raise ProjectLockedError(
            "This project is already open in another ClastOS session"
            + (f" (process {holder_pid})" if holder_pid else "")
            + ". Close that session and try again.",
            holder_pid=holder_pid,
        ) from exc

    if holder_pid is None or holder_pid == os.getpid():
        raise ProjectLockedError(
            "This project is already open in another ClastOS session. "
            "Close that session and try again.",
            holder_pid=holder_pid,
        ) from exc

    _terminate_holder(holder_pid, db_path)
    gc.collect()
    conn, last_exc = _connect_when_unlocked(db_path, _LOCK_RELEASE_TIMEOUT_SECONDS)
    if conn is not None:
        return conn
    if last_exc is not None and _is_wal_replay_failure(str(last_exc)):
        return _open_after_wal_recovery(db_path, last_exc, force=True)
    raise ProjectLockedError(
        "Another ClastOS session is still using this project. "
        "Close that session and try again.",
        holder_pid=holder_pid,
    ) from exc


def _open_after_wal_recovery(
    db_path: str, exc: Exception, force: bool
) -> duckdb.DuckDBPyConnection:
    if not force:
        raise ProjectWalRecoveryError(
            "This project did not close cleanly: its write-ahead log (WAL) "
            "could not be replayed. Recover the project to continue from its "
            "last checkpoint."
        ) from exc

    quarantine = _quarantine_wal(db_path)
    gc.collect()
    try:
        conn = _connect(db_path)
    except Exception as retry_exc:
        kept = f" The unusable log was kept at {quarantine}." if quarantine else ""
        raise ProjectWalRecoveryError(
            "This project did not close cleanly and could not be recovered. "
            f"Restore it from a backup to continue.{kept}"
        ) from retry_exc
    logger.warning(
        "Project opened from its last checkpoint; the unusable write-ahead log "
        "was kept at %s",
        quarantine,
    )
    return conn


def open_project_database(db_path: str, force: bool = False) -> duckdb.DuckDBPyConnection:
    try:
        return _connect(db_path)
    except Exception as err:  # noqa: BLE001 - translated into typed errors
        raw = str(err)
        cause = err

    if _is_lock_conflict(raw):
        return _open_after_lock_release(db_path, cause, force=force)

    if _is_wal_replay_failure(raw):
        return _open_after_wal_recovery(db_path, cause, force=force)

    raise ProjectDatabaseError(
        f"Project database could not be opened. The DuckDB file may be "
        f"corrupted. ({raw})"
    ) from cause
