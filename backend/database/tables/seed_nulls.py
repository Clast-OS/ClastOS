"""Seed null value registry."""
import uuid


def seed_null_values(conn):
    builtin_nulls = [
        (-9999.25, "LAS standard", "builtin", "high"),
        (-9999, "Truncated LAS null", "builtin", "high"),
        (-999.25, "Service company alt", "builtin", "medium"),
        (-999, "Short null", "builtin", "medium"),
        (-32768, "Legacy integer null", "builtin", "medium"),
        (9999, "Positive null", "builtin", "low"),
        (999, "Short positive null", "builtin", "low"),
        (1e30, "Scientific null", "builtin", "medium"),
        (-1e30, "Negative sci null", "builtin", "medium"),
    ]
    for val, label, source, conf in builtin_nulls:
        exists = conn.execute("SELECT 1 FROM null_value_registry WHERE value = ? AND label = ?", [val, label]).fetchone()
        if not exists:
            conn.execute("INSERT INTO null_value_registry (registry_id, value, label, source, confidence) VALUES (?, ?, ?, ?, ?)", [str(uuid.uuid4()), val, label, source, conf])
