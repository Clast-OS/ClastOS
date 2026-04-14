"""Regression tests for upgrading older PWLS catalog table shapes."""
import duckdb

from database.tables.tables_catalog import create_catalog_tables


def test_create_catalog_tables_migrates_legacy_pwls_tables():
    conn = duckdb.connect(":memory:")
    conn.execute("CREATE TABLE curves (curve_id TEXT)")
    conn.execute("CREATE TABLE pwls_curve_tool_map (mnemonic TEXT)")
    conn.execute("CREATE TABLE pwls_curve_aliases (mnemonic TEXT)")

    create_catalog_tables(conn)

    tool_cols = {
        row[1] for row in conn.execute("PRAGMA table_info('pwls_curve_tool_map')").fetchall()
    }
    alias_cols = {
        row[1] for row in conn.execute("PRAGMA table_info('pwls_curve_aliases')").fetchall()
    }

    assert {"mnemonic", "mnemonic_norm", "company_code", "tool_code"} <= tool_cols
    assert {
        "mnemonic",
        "mnemonic_norm",
        "company_code",
        "property_name",
        "quantity_name",
        "description",
    } <= alias_cols


def test_create_catalog_tables_backfills_mnemonic_norm():
    conn = duckdb.connect(":memory:")
    conn.execute("CREATE TABLE curves (curve_id TEXT)")
    conn.execute("CREATE TABLE pwls_curve_tool_map (mnemonic TEXT)")
    conn.execute("INSERT INTO pwls_curve_tool_map (mnemonic) VALUES ('RHO-Z')")
    conn.execute("CREATE TABLE pwls_curve_aliases (mnemonic TEXT)")
    conn.execute("INSERT INTO pwls_curve_aliases (mnemonic) VALUES ('GR ')")

    create_catalog_tables(conn)

    tool_norm = conn.execute(
        "SELECT mnemonic_norm FROM pwls_curve_tool_map LIMIT 1"
    ).fetchone()[0]
    alias_norm = conn.execute(
        "SELECT mnemonic_norm FROM pwls_curve_aliases LIMIT 1"
    ).fetchone()[0]

    assert tool_norm == "rhoz"
    assert alias_norm == "gr"
