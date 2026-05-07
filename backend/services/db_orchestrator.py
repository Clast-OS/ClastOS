import asyncio
import traceback
from typing import Any, Callable

from database.connection import get_db
from database.audit import log_action


class DbOrchestrator:
    _instance: "DbOrchestrator | None" = None

    def __new__(cls) -> "DbOrchestrator":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._queue: asyncio.Queue[Callable[[], Any]] = asyncio.Queue()
            cls._instance._worker_task: asyncio.Task[None] | None = None
            cls._instance._running = False
            cls._instance._processing = False
        return cls._instance

    async def start(self) -> None:
        if self._running:
            return
        self._running = True
        self._worker_task = asyncio.create_task(self._worker())

    async def stop(self) -> None:
        self._running = False
        if self._worker_task:
            await self._queue.put(self._noop)
            try:
                await asyncio.wait_for(self._worker_task, timeout=5.0)
            except asyncio.TimeoutError:
                self._worker_task.cancel()

    async def submit(self, fn: Callable[..., Any], *args: Any) -> Any:
        loop = asyncio.get_event_loop()
        future: asyncio.Future[Any] = loop.create_future()

        async def wrapper() -> None:
            try:
                result = await loop.run_in_executor(None, fn, *args)
                future.set_result(result)
            except Exception as e:
                future.set_exception(e)

        await self._queue.put(wrapper)
        return await future

    @property
    def is_idle(self) -> bool:
        return self._queue.qsize() == 0 and not self._processing

    async def _worker(self) -> None:
        while self._running:
            try:
                task_fn = await asyncio.wait_for(self._queue.get(), timeout=1.0)
                self._processing = True
                try:
                    await task_fn()
                except Exception:
                    conn = get_db.get_connection()
                    log_action(conn, user_id="SYSTEM", action_type="ORCHESTRATOR_ERROR",
                               object_type="db_orchestrator", object_id="queue_worker",
                               object_name="Orchestrator Worker",
                               description=f"Task failed: {traceback.format_exc()}")
                finally:
                    self._processing = False
            except asyncio.TimeoutError:
                continue

    @staticmethod
    async def _noop() -> None:
        return


def get_orchestrator() -> DbOrchestrator:
    return DbOrchestrator()