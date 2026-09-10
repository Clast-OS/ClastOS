"""Seed critical aliases."""
import uuid
from datetime import datetime, timezone
from .seed_data import CRITICAL_ALIASES


def seed_critical_aliases(conn):
    for mnemonic, pwls_property_id, quantity_type in CRITICAL_ALIASES:
        alias_id = str(uuid.uuid5(uuid.NAMESPACE_URL, f"clastos:alias:{mnemonic}"))
        conn.execute("INSERT OR IGNORE INTO aliases (alias_id, original_name, mnemonic, standard_mnemonic, pwls_property_id, pwls_tool_class, quantity_type, confidence, source, added_by, added_date, notes) VALUES (?, ?, ?, ?, ?, ?, ?, 'high', 'pwls', 'SYSTEM', ?, ?)", [alias_id, mnemonic, mnemonic, mnemonic, pwls_property_id, quantity_type, quantity_type, datetime.now(timezone.utc), "Critical display-default alias bootstrap"])
