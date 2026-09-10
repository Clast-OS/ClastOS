import asyncio
import json
from pathlib import Path
import logging

logger = logging.getLogger(__name__)


def start_janitor(orchestrator) -> asyncio.Task:
    settings_path = Path(__file__).resolve().parent.parent / "config" / "settings.json"
    run_interval_minutes = 60
    if settings_path.exists():
        with open(settings_path) as f:
            cfg = json.load(f)
        run_interval_minutes = cfg.get("janitor", {}).get("run_interval_minutes", 60)

    async def _loop() -> None:
        from database.connection import get_db
        from services.migration import run_migration
        from services.janitor import cleanup_expired

        # Resolve the connection inside the loop: the active project (and its
        # underlying handle) can change between iterations, and a handle
        # captured once here would go stale after a project switch.
        try:
            run_migration(get_db.get_connection())
        except Exception as e:
            logger.warning("Janitor migration error: %s", e)

        while True:
            await asyncio.sleep(run_interval_minutes * 60)
            try:
                conn = get_db.get_connection()
                deleted = await cleanup_expired(conn)
                if deleted.get("curves", 0) > 0 and orchestrator.is_idle:
                    conn.execute("CHECKPOINT")
            except Exception as e:
                logger.warning("Janitor cleanup error: %s", e)

    task = asyncio.create_task(_loop())
    task.add_done_callback(_log_task_end)
    return task


def _log_task_end(task: asyncio.Task) -> None:
    try:
        task.result()
    except asyncio.CancelledError:
        pass
    except Exception as exc:
        logger.error("Janitor loop ended with error: %s", exc)