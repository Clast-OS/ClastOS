"""Null value registry and curve type ranges tables."""


def create_null_value_registry_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS null_value_registry (
            registry_id TEXT PRIMARY KEY,
            value DOUBLE NOT NULL,
            label TEXT NOT NULL,
            source TEXT NOT NULL,
            confidence TEXT NOT NULL,
            curve_type TEXT,
            project_id TEXT REFERENCES projects(project_id),
            added_by TEXT REFERENCES users(user_id),
            notes TEXT
        )
    """)


def create_curve_type_ranges_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS curve_type_ranges (
            curve_type TEXT PRIMARY KEY,
            min_physical DOUBLE NOT NULL,
            max_physical DOUBLE NOT NULL,
            min_typical DOUBLE NOT NULL,
            max_typical DOUBLE NOT NULL,
            unit TEXT NOT NULL,
            notes TEXT
        )
    """)
