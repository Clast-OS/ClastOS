"""Events API — thin route for draining pending backend events."""
from fastapi import APIRouter

from services.event_bridge import get_event_bridge

router = APIRouter(prefix="/events", tags=["events"])


@router.get("/drain")
async def drain_events() -> list[dict]:
    bridge = get_event_bridge()
    events = await bridge.drain()
    return [{"type": e.type, "payload": e.payload} for e in events]