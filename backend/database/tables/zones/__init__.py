"""Zone table definitions."""
from .table_zone_datasets import create_zone_datasets_table
from .table_zone_slots import create_zone_slots_table
from .table_zone_journal import create_zone_journal_table


def _migrate_zone_tables_if_needed(conn) -> None:
    """Drop zone tables created with old cross-column CHECK constraints.

    DuckDB 1.4.4 crashes (INTERNAL Error: optional pointer not set) when
    the binder processes table-level cross-column CHECK constraints such as
    CHECK (envelope_top_md < envelope_base_md).  Any project database that
    has these tables in the catalog will crash on every subsequent open,
    including when a second connection is opened for the PWLS background sync.

    Zone tables are new (no user data yet), so a drop-and-recreate migration
    is safe.
    """
    try:
        row = conn.execute("""
            SELECT COUNT(*) FROM information_schema.check_constraints
            WHERE constraint_name LIKE 'zone_%'
              AND (
                (LOWER(check_clause) LIKE '%envelope_top_md%'
                 AND LOWER(check_clause) LIKE '%envelope_base_md%')
                OR
                (LOWER(check_clause) LIKE '%top_md%'
                 AND LOWER(check_clause) LIKE '%base_md%')
              )
        """).fetchone()
        if row and row[0] > 0:
            conn.execute("DROP TABLE IF EXISTS zone_edit_journal")
            conn.execute("DROP TABLE IF EXISTS zone_slots")
            conn.execute("DROP TABLE IF EXISTS zone_datasets")
    except Exception:
        pass


def create_zone_tables(conn):
    """Create all zone tables."""
    _migrate_zone_tables_if_needed(conn)
    create_zone_datasets_table(conn)
    create_zone_slots_table(conn)
    create_zone_journal_table(conn)


__all__ = ["create_zone_tables"]
