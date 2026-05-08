import asyncio
from pathlib import Path

import duckdb

from database.connection import get_db
from database.schema import init_schema
from services.db_orchestrator import DbOrchestrator, get_orchestrator


def _reset() -> None:
    DbOrchestrator._instance = None


def _setup_db(tmp_path: Path) -> str:
    db_path = str(tmp_path / "reuse.duckdb")
    conn = duckdb.connect(db_path)
    init_schema(conn)
    conn.close()
    return db_path


def _run_once(db_path: str, value: int) -> int:
    async def _case() -> int:
        get_db.initialize(db_path)
        orchestrator = get_orchestrator()
        await orchestrator.start()
        result = await orchestrator.submit(lambda: value)
        await orchestrator.stop()
        get_db.close()
        return result

    return asyncio.run(_case())


def test_orchestrator_rebinds_queue_for_new_event_loops(tmp_path: Path):
    _reset()
    db_path = _setup_db(tmp_path)
    assert _run_once(db_path, 1) == 1
    assert _run_once(db_path, 2) == 2
