"""Agent proposal queue tables."""
from .table_agent_proposals import create_agent_proposals_table


def create_proposal_tables(conn):
    """Create proposal queue tables (idempotent)."""
    create_agent_proposals_table(conn)


__all__ = ["create_proposal_tables"]
