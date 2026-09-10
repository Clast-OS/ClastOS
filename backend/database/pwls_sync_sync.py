"""PWLS sync operations."""
import logging
import json
from datetime import datetime, timezone
from typing import Dict, Any
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

logger = logging.getLogger(__name__)

PWLS_PROPERTIES_URL = "https://raw.githubusercontent.com/geosoft-as/pwls/main/json/properties.json"


def sync_pwls_properties(conn) -> Dict[str, Any]:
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
            cursor.execute("INSERT OR REPLACE INTO pwls_properties (property_id, property_name, quantity_type, base_unit, description, last_synced) VALUES (?, ?, ?, ?, ?, ?)", [property_id, prop.get("name", property_id), prop.get("quantityType") or prop.get("quantity_type"), prop.get("baseUnit") or prop.get("unit"), prop.get("description"), datetime.now(timezone.utc)])
            count += 1
        logger.info("PWLS synced %s properties", count)
        return {"synced": count, "failed": False, "error": None}
    except (HTTPError, URLError, TimeoutError, ValueError) as exc:
        logger.warning("PWLS sync failed (using cached data): %s", exc)
        return {"synced": 0, "failed": True, "error": str(exc)}
