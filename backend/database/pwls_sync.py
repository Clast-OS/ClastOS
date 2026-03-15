from __future__ import annotations

import json
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

import duckdb

from database.connection import get_active_project, get_db

PWLS_PROPERTIES_URL = "https://raw.githubusercontent.com/geosoft-as/pwls/main/json/properties.json"
PWLS_CHANNELS_URL = "https://raw.githubusercontent.com/geosoft-as/pwls/main/json/channels.json"


def sync_pwls_properties(conn) -> Dict[str, Any]:
    """
    Fetch PWLS properties JSON from GitHub and upsert into
    pwls_properties table. Run in background — never blocks startup.
    Returns: {"synced": int, "failed": bool, "error": str|None}
    """
    try:
        with urlopen(PWLS_PROPERTIES_URL, timeout=10) as response:
            status_code = getattr(response, "status", 200)
            if status_code >= 400:
                raise HTTPError(PWLS_PROPERTIES_URL, status_code, "PWLS sync failed", response.headers, None)
            data = json.load(response)

        properties = data if isinstance(data, list) else data.get("properties", [])
        cursor = conn.cursor()

        count = 0
        for prop in properties:
            property_id = prop.get("id") or prop.get("name", "").lower().replace(" ", "_")
            if not property_id:
                continue

            cursor.execute(
                """
                INSERT OR REPLACE INTO pwls_properties
                (property_id, property_name, quantity_type, base_unit, description, last_synced)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                [
                    property_id,
                    prop.get("name", property_id),
                    prop.get("quantityType") or prop.get("quantity_type"),
                    prop.get("baseUnit") or prop.get("unit"),
                    prop.get("description"),
                    datetime.utcnow(),
                ],
            )
            count += 1

        print(f"[PWLS] Synced {count} properties")
        return {"synced": count, "failed": False, "error": None}
    except (HTTPError, URLError, TimeoutError, ValueError) as exc:
        print(f"[PWLS] Sync failed (using cached data): {exc}")
        return {"synced": 0, "failed": True, "error": str(exc)}


def get_pwls_status(conn) -> Dict[str, Any]:
    """Return current PWLS-related counts and last sync timestamp."""

    properties_count = int(conn.execute("SELECT COUNT(*) FROM pwls_properties").fetchone()[0])
    aliases_count = int(
        conn.execute("SELECT COUNT(*) FROM aliases WHERE source = 'pwls'").fetchone()[0]
    )
    display_defaults_count = int(
        conn.execute("SELECT COUNT(*) FROM curve_display_defaults").fetchone()[0]
    )
    last_synced = conn.execute("SELECT MAX(last_synced) FROM pwls_properties").fetchone()[0]

    return {
        "properties_count": properties_count,
        "aliases_count": aliases_count,
        "display_defaults_count": display_defaults_count,
        "last_synced": last_synced.isoformat() if last_synced is not None else None,
    }


def _resolve_active_db_path() -> Optional[str]:
    active_project = get_active_project()
    project_path = active_project.get("project_path")
    if project_path:
        db_path = Path(project_path) / "project.duckdb"
        if db_path.exists():
            return str(db_path)

    db_path = getattr(get_db, "_db_path", None)
    if isinstance(db_path, str) and db_path and db_path != ":memory:":
        return db_path

    return None


def _sync_pwls_with_fresh_connection(db_path: str) -> None:
    conn = duckdb.connect(db_path)
    try:
        sync_pwls_properties(conn)
    finally:
        conn.close()


def sync_pwls_in_background(_conn=None) -> threading.Thread:
    """Call this on app startup — runs sync in background thread."""

    db_path = _resolve_active_db_path()
    if not db_path:
        thread = threading.Thread(target=lambda: None, daemon=True)
        thread.start()
        return thread

    thread = threading.Thread(
        target=_sync_pwls_with_fresh_connection,
        args=(db_path,),
        daemon=True,
    )
    thread.start()
    return thread
