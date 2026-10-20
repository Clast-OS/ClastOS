"""Recovery behavior when a project database is locked or has a bad WAL.

These tests use real DuckDB files and a real second process, because the
whole point of the recovery path is what happens to the files on disk.
"""
import os
import signal
import subprocess
import sys
import time

import duckdb
import pytest

from database.project_db_connect import (
    ProjectDatabaseError,
    ProjectLockedError,
    ProjectWalRecoveryError,
    _process_holds_file,
    open_project_database,
)

HOLDER_SCRIPT = """
import sys, time
import duckdb
conn = duckdb.connect(sys.argv[1])
conn.execute("CREATE TABLE IF NOT EXISTS wells(id INTEGER, name VARCHAR)")
conn.execute("INSERT INTO wells VALUES (1, 'from-holder')")
sys.stdout.write("ready\\n")
sys.stdout.flush()
time.sleep(120)
"""


def _start_holder(db_path: str) -> subprocess.Popen:
    """Start a second process that holds the DuckDB write lock."""
    proc = subprocess.Popen(
        [sys.executable, "-c", HOLDER_SCRIPT, db_path],
        stdout=subprocess.PIPE,
        text=True,
    )
    assert proc.stdout is not None
    assert proc.stdout.readline().strip() == "ready"
    return proc


def _corrupt_wal(db_path: str) -> None:
    """Leave an unreplayable WAL behind, the way a hard kill can."""
    script = (
        "import os, signal, sys, duckdb\n"
        "conn = duckdb.connect(sys.argv[1])\n"
        "conn.execute('CREATE TABLE t(i INTEGER)')\n"
        "conn.execute('INSERT INTO t VALUES (1)')\n"
        "os.kill(os.getpid(), signal.SIGKILL)\n"
    )
    subprocess.run([sys.executable, "-c", script, db_path], check=False)
    wal_path = f"{db_path}.wal"
    data = bytearray(open(wal_path, "rb").read())
    assert data, "expected a WAL with pending transactions"
    for index in range(40, min(200, len(data))):
        data[index] ^= 0xFF
    with open(wal_path, "wb") as handle:
        handle.write(bytes(data))


def _wait_until(predicate, timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.05)
    return False


def test_locked_project_is_not_reported_as_a_wal_failure(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    holder = _start_holder(db_path)
    try:
        with pytest.raises(ProjectLockedError) as excinfo:
            open_project_database(db_path)
        assert "already open in another ClastOS session" in str(excinfo.value)
        assert "remove the WAL" not in str(excinfo.value)
        assert not isinstance(excinfo.value, ProjectWalRecoveryError)
    finally:
        holder.kill()
        holder.wait()


def test_failed_open_never_deletes_the_live_wal(tmp_path):
    """The WAL belongs to the lock holder, not to a broken recovery."""
    db_path = str(tmp_path / "project.duckdb")
    holder = _start_holder(db_path)
    try:
        wal_path = f"{db_path}.wal"
        assert os.path.exists(wal_path)
        with pytest.raises(ProjectLockedError):
            open_project_database(db_path)
        assert os.path.exists(wal_path), "the live WAL must survive a failed open"
    finally:
        holder.kill()
        holder.wait()


def test_force_open_stops_the_holder_and_replays_its_wal(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    holder = _start_holder(db_path)
    try:
        conn = open_project_database(db_path, force=True)
        rows = conn.execute("SELECT name FROM wells").fetchall()
        conn.close()
        assert rows == [("from-holder",)], "the holder's WAL must be replayed"
        assert _wait_until(lambda: holder.poll() is not None), "holder must be stopped"
    finally:
        if holder.poll() is None:
            holder.kill()
            holder.wait()


def test_corrupt_wal_without_force_reports_a_recovery_error(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    _corrupt_wal(db_path)
    with pytest.raises(ProjectWalRecoveryError) as excinfo:
        open_project_database(db_path)
    assert "did not close cleanly" in str(excinfo.value)


def test_force_open_quarantines_a_corrupt_wal_instead_of_deleting_it(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    _corrupt_wal(db_path)
    wal_path = f"{db_path}.wal"
    conn = open_project_database(db_path, force=True)
    conn.close()
    assert not os.path.exists(wal_path), "the unreplayable WAL must be moved aside"
    quarantined = [name for name in os.listdir(tmp_path) if ".wal.corrupt-" in name]
    assert quarantined, "the unusable WAL must be kept for a manual restore"


def test_unreadable_file_is_not_reported_as_a_lock_or_wal_failure(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    with open(db_path, "wb") as handle:
        handle.write(b"this is not a duckdb database")
    with pytest.raises(ProjectDatabaseError) as excinfo:
        open_project_database(db_path)
    assert "WAL" not in str(excinfo.value)
    assert "lock" not in str(excinfo.value).lower()


def test_recovery_leaves_no_wal_behind_after_a_clean_close(tmp_path):
    db_path = str(tmp_path / "project.duckdb")
    conn = duckdb.connect(db_path)
    conn.execute("CREATE TABLE t(i INTEGER)")
    conn.close()
    assert not os.path.exists(f"{db_path}.wal")


def test_lock_holder_is_confirmed_before_it_is_terminated(tmp_path):
    """A recycled PID must never be killed on the strength of DuckDB's word."""
    db_path = str(tmp_path / "project.duckdb")
    bystander = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(30)"])
    holder = _start_holder(db_path)
    try:
        assert _process_holds_file(holder.pid, db_path) is True
        assert _process_holds_file(bystander.pid, db_path) is False
    finally:
        for proc in (holder, bystander):
            if proc.poll() is None:
                proc.kill()
            proc.wait()
