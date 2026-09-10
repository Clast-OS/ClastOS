import asyncio
from dataclasses import dataclass, field
from typing import Any


@dataclass
class ClastOSEvent:
    type: str
    payload: dict[str, Any] = field(default_factory=dict)


class EventBridge:
    _instance: "EventBridge | None" = None

    def __new__(cls) -> "EventBridge":
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._queue: asyncio.Queue[ClastOSEvent] = asyncio.Queue()
        return cls._instance

    async def emit(self, event_type: str, payload: dict[str, Any] | None = None) -> None:
        await self._queue.put(ClastOSEvent(type=event_type, payload=dict(payload) if payload else {}))

    async def drain(self) -> list[ClastOSEvent]:
        events: list[ClastOSEvent] = []
        while True:
            try:
                events.append(self._queue.get_nowait())
            except asyncio.QueueEmpty:
                break
        return events


def get_event_bridge() -> EventBridge:
    return EventBridge()