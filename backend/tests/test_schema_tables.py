"""Tests for schema initialization and idempotency."""
import pytest
import duckdb
from database.connection import get_db
from database.schema import init_schema


@pytest.fixture
def db_conn():
    get_db.initialize(':memory:')
    conn = get_db.get_connection()
    yield conn
    get_db.close()


def test_tables_created(db_conn):
    tables = db_conn.execute("SELECT table_name FROM information_schema.tables WHERE table_schema = 'main'").fetchall()
    table_names = [t[0] for t in tables]
    expected_tables = ['users', 'projects', 'project_sessions', 'wells', 'datasets', 'aliases', 'null_value_registry', 'curve_type_ranges', 'curves', 'curve_data', 'text_curve_data', 'depth_gaps', 'deviation_surveys', 'deviation_survey_data', 'vault_files', 'audit_log', 'workflows', 'workflow_runs']
    for table in expected_tables:
        assert table in table_names


def test_idempotency(db_conn):
    init_schema(db_conn)
    null_count = db_conn.execute("SELECT count(*) FROM null_value_registry WHERE source = 'builtin'").fetchone()[0]
    assert null_count == 9
    range_count = db_conn.execute("SELECT count(*) FROM curve_type_ranges").fetchone()[0]
    assert range_count == 7


def test_null_value_registry_seed(db_conn):
    null_count = db_conn.execute("SELECT count(*) FROM null_value_registry WHERE source = 'builtin'").fetchone()[0]
    assert null_count == 9


def test_curve_type_ranges_seed(db_conn):
    range_count = db_conn.execute("SELECT count(*) FROM curve_type_ranges").fetchone()[0]
    assert range_count == 7
