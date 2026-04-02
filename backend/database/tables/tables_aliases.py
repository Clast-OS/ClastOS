"""Aliases and PWLS properties tables."""


def create_aliases_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS aliases (
            alias_id TEXT PRIMARY KEY,
            original_name TEXT NOT NULL,
            mnemonic TEXT,
            standard_mnemonic TEXT NOT NULL,
            pwls_property_id TEXT,
            pwls_tool_class TEXT,
            quantity_type TEXT,
            confidence TEXT NOT NULL,
            source TEXT NOT NULL,
            pwls_version TEXT,
            added_by TEXT REFERENCES users(user_id),
            added_date TIMESTAMP,
            notes TEXT
        )
    """)
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS mnemonic TEXT")
    conn.execute("ALTER TABLE aliases ADD COLUMN IF NOT EXISTS quantity_type TEXT")
    conn.execute("UPDATE aliases SET mnemonic = COALESCE(mnemonic, original_name)")


def create_pwls_properties_table(conn):
    conn.execute("""
        CREATE TABLE IF NOT EXISTS pwls_properties (
            property_id TEXT PRIMARY KEY,
            property_name TEXT NOT NULL,
            quantity_type TEXT,
            base_unit TEXT,
            description TEXT,
            last_synced TIMESTAMP
        )
    """)
