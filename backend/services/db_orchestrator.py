import asyncio
import traceback
from typing import Any, Callable

from database.audit import log_action
from database.connection import get_db

class DbOrchestrator:
    _instance: "DbOrchestrator | None" = None

    def __new__(cls) -> "DbOrchestrator":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._queue = cls._instance._worker_task = cls._instance._loop = None
            cls._instance._running = cls._instance._processing = False
        return cls._instance

    async def start(self) -> None:
        loop = asyncio.get_running_loop()
        if self._worker_task and not self._worker_task.done() and self._loop is loop:
            self._running = True
            return
        self._queue, self._loop = asyncio.Queue(), loop
        self._worker_task = asyncio.create_task(self._worker())
        self._running = True
        self._processing = False

    async def stop(self) -> None:
        self._running = False
        if self._worker_task and self._queue is not None:
            await self._queue.put(self._noop)
            try:
                await asyncio.wait_for(self._worker_task, timeout=5.0)
            except asyncio.TimeoutError:
                self._worker_task.cancel()
        self._queue = self._worker_task = self._loop = None
        self._processing = False

    async def submit(self, fn: Callable[..., Any], *args: Any) -> Any:
        if self._queue is None or self._worker_task is None or self._worker_task.done():
            await self.start()
        loop = asyncio.get_running_loop()
        future: asyncio.Future[Any] = loop.create_future()

        async def wrapper() -> None:
            try:
                future.set_result(await loop.run_in_executor(None, fn, *args))
            except Exception as exc:
                future.set_exception(exc)

        await self._queue.put(wrapper)
        return await future

    @property
    def is_idle(self) -> bool:
        return not self._processing and (self._queue is None or self._queue.qsize() == 0)

    async def _worker(self) -> None:
        while self._running and self._queue is not None:
            try:
                task_fn = await asyncio.wait_for(self._queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            self._processing = True
            try:
                await task_fn()
            except Exception:
                log_action(get_db.get_connection(), "SYSTEM", "ORCHESTRATOR_ERROR",
                           "db_orchestrator", "queue_worker", "Orchestrator Worker",
                           f"Task failed: {traceback.format_exc()}")
            finally:
                self._processing = False

    @staticmethod
    async def _noop() -> None:
        return


def get_orchestrator() -> DbOrchestrator:
    return DbOrchestrator()
