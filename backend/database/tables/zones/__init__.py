"""Zone table definitions."""
from .table_zone_datasets import create_zone_datasets_table
from .table_zone_slots import create_zone_slots_table
from .table_zone_journal import create_zone_journal_table


def create_zone_tables(conn):
    """Create all zone tables."""
    create_zone_datasets_table(conn)
    create_zone_slots_table(conn)
    create_zone_journal_table(conn)


__all__ = ["create_zone_tables"]
