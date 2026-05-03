"""JSON snapshot helpers for zone journal persistence."""
import datetime
import json


def _snapshot_json(slots: list) -> str:
    def default(value):
        if isinstance(value, (datetime.date, datetime.datetime)):
            return value.isoformat()
        raise TypeError(f"Object of type {type(value).__name__} is not JSON serializable")
    return json.dumps(slots, default=default)
