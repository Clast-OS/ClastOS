"""PWLS lookup operations."""
from typing import Dict, Any


def get_pwls_status(conn) -> Dict[str, Any]:
    properties_count = int(conn.execute("SELECT COUNT(*) FROM pwls_properties").fetchone()[0])
    aliases_count = int(conn.execute("SELECT COUNT(*) FROM aliases WHERE source = 'pwls'").fetchone()[0])
    display_defaults_count = int(conn.execute("SELECT COUNT(*) FROM curve_display_defaults").fetchone()[0])
    last_synced = conn.execute("SELECT MAX(last_synced) FROM pwls_properties").fetchone()[0]
    return {"properties_count": properties_count, "aliases_count": aliases_count, "display_defaults_count": display_defaults_count, "last_synced": last_synced.isoformat() if last_synced is not None else None}
