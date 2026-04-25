import duckdb

from services.dataset_naming import get_unique_dataset_name


def _conn():
    conn = duckdb.connect(":memory:")
    conn.execute(
        "CREATE TABLE datasets (dataset_id TEXT, well_id TEXT, "
        "dataset_name TEXT, is_active BOOLEAN)"
    )
    conn.execute(
        "CREATE TABLE curves (dataset_id TEXT, is_active BOOLEAN, point_count INT)"
    )
    return conn


def test_unique_dataset_name_ignores_inactive_rows():
    conn = _conn()
    conn.execute("INSERT INTO datasets VALUES ('d1', 'w1', 'Vsh_Results', FALSE)")
    conn.execute("INSERT INTO curves VALUES ('d1', TRUE, 10)")
    assert get_unique_dataset_name(conn, "w1", "Vsh_Results") == "Vsh_Results"
    conn.close()


def test_unique_dataset_name_ignores_empty_active_rows():
    conn = _conn()
    conn.execute("INSERT INTO datasets VALUES ('d1', 'w1', 'Vsh_Results', TRUE)")
    conn.execute("INSERT INTO datasets VALUES ('d2', 'w1', 'Vsh_Results_2', TRUE)")
    conn.execute("INSERT INTO curves VALUES ('d1', FALSE, 10), ('d2', TRUE, 0)")
    assert get_unique_dataset_name(conn, "w1", "Vsh_Results") == "Vsh_Results"
    conn.close()


def test_unique_dataset_name_suffixes_visible_active_rows_only():
    conn = _conn()
    conn.execute("INSERT INTO datasets VALUES ('d1', 'w1', 'Vsh_Results', TRUE)")
    conn.execute("INSERT INTO datasets VALUES ('d2', 'w1', 'Vsh_Results_2', TRUE)")
    conn.execute("INSERT INTO curves VALUES ('d1', TRUE, 10), ('d2', FALSE, 10)")
    assert get_unique_dataset_name(conn, "w1", "Vsh_Results") == "Vsh_Results_2"
    conn.close()
