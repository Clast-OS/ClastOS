import asyncio
from pathlib import Path

import duckdb
import pytest

from database.connection import get_db
from database.schema import init_schema
from services.db_orchestrator import DbOrchestrator

pytestmark = pytest.mark.asyncio(loop_scope="function")


def _reset_orchestrator() -> None:
    DbOrchestrator._instance = None


async def _setup_db(tmp_path: Path) -> str:
    db_path = str(tmp_path / "test.duckdb")
    conn = duckdb.connect(db_path)
    init_schema(conn)
    conn.close()
    return db_path


async def test_orchestrator_sequential_execution(tmp_path: Path):
    _reset_orchestrator()
    db_path = await _setup_db(tmp_path)
    get_db.initialize(db_path)

    from services.db_orchestrator import get_orchestrator
    orchestrator = get_orchestrator()
    await orchestrator.start()

    results: list[int] = []

    def _write_task(n: int) -> int:
        results.append(n)
        return n

    tasks = [orchestrator.submit(_write_task, i) for i in range(5)]
    values = await asyncio.gather(*tasks)

    assert values == [0, 1, 2, 3, 4]
    assert results == [0, 1, 2, 3, 4]

    await orchestrator.stop()
    get_db.close()


async def test_orchestrator_error_isolation(tmp_path: Path):
    _reset_orchestrator()
    db_path = await _setup_db(tmp_path)
    get_db.initialize(db_path)

    from services.db_orchestrator import get_orchestrator
    orchestrator = get_orchestrator()
    await orchestrator.start()

    def _failing() -> int:
        raise ValueError("boom")

    def _ok() -> str:
        return "ok"

    with pytest.raises(ValueError, match="boom"):
        await orchestrator.submit(_failing)

    result = await orchestrator.submit(_ok)
    assert result == "ok"

    await orchestrator.stop()
    get_db.close()


async def test_orchestrator_is_idle(tmp_path: Path):
    _reset_orchestrator()
    db_path = await _setup_db(tmp_path)
    get_db.initialize(db_path)

    from services.db_orchestrator import get_orchestrator
    orchestrator = get_orchestrator()
    await orchestrator.start()

    assert orchestrator.is_idle

    def _sleep() -> int:
        import time
        time.sleep(0.1)
        return 42

    task = asyncio.create_task(orchestrator.submit(_sleep))
    await asyncio.sleep(0.02)
    assert not orchestrator.is_idle

    result = await task
    assert result == 42
    assert orchestrator.is_idle

    await orchestrator.stop()
    get_db.close()